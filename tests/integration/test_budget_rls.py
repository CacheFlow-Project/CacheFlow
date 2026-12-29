"""Row Level Security pentru bugetul lunar (#93, schema #171): fiecare vede și modifică doar bugetul lui.

Acoperă punctul 2 din review-ul #93 (izolarea A/B la nivel de bază de date). Testele lovesc
direct API-ul PostgREST, ca un browser (anon + token), deci verifică politicile RLS din #171, nu
Server Actions (acelea sunt TypeScript). Atomicitatea `applyAllocations` (punctul 3) ține de logica
din Server Action (validare înainte de un singur upsert) și e verificată separat.
"""

import pytest

from support.supabase_api import SupabaseApi

MONTH = "2026-12-01"


@pytest.fixture
def budget_of(api: SupabaseApi, make_user):
    """Creează (ca serverul) un buget cu o categorie și o cheltuială pentru un utilizator nou."""

    def factory() -> dict:
        user = make_user()
        budget = api.admin_insert("budgets", {"user_id": user.id, "month": MONTH, "income": 1000})
        category = api.admin_insert(
            "budget_categories",
            {"budget_id": budget["id"], "name": "Chirie", "group": "nevoi", "allocated": 100, "position": 1},
        )
        expense = api.admin_insert(
            "expenses", {"user_id": user.id, "category_id": category["id"], "amount": 50, "spent_on": MONTH}
        )
        return {"user": user, "budget": budget, "category": category, "expense": expense}

    return factory


def rows(api: SupabaseApi, table: str, headers: dict, query: str) -> list[dict]:
    """Rândurile vizibile pentru `headers`; un refuz (401/403) e la fel de bun ca o listă goală."""
    response = api.select(table, headers, query)
    return response.json() if response.status_code == 200 else []


# ---- Citire: proprietarul vede, ceilalți nu ----


def test_proprietarul_isi_vede_bugetul(api: SupabaseApi, budget_of):
    """Control pozitiv: fără el, listele goale de mai jos n-ar dovedi nimic."""
    data = budget_of()
    headers = api.user_headers(data["user"])
    assert len(rows(api, "budgets", headers, f"select=*&id=eq.{data['budget']['id']}")) == 1
    assert len(rows(api, "budget_categories", headers, f"select=*&budget_id=eq.{data['budget']['id']}")) == 1
    assert len(rows(api, "expenses", headers, f"select=*&user_id=eq.{data['user'].id}")) == 1


def test_alt_utilizator_nu_vede_bugetul(api: SupabaseApi, budget_of, make_user):
    data = budget_of()
    headers = api.user_headers(make_user())
    assert rows(api, "budgets", headers, f"select=*&id=eq.{data['budget']['id']}") == []
    assert rows(api, "budget_categories", headers, f"select=*&budget_id=eq.{data['budget']['id']}") == []
    assert rows(api, "expenses", headers, f"select=*&user_id=eq.{data['user'].id}") == []


def test_vizitatorul_fara_cont_nu_vede_bugetul(api: SupabaseApi, budget_of):
    data = budget_of()
    headers = api.anon_headers()
    assert rows(api, "budgets", headers, f"select=*&id=eq.{data['budget']['id']}") == []
    assert rows(api, "budget_categories", headers, f"select=*&budget_id=eq.{data['budget']['id']}") == []
    assert rows(api, "expenses", headers, f"select=*&user_id=eq.{data['user'].id}") == []


# ---- Scriere: nimeni nu modifică bugetul altcuiva ----


def test_nu_poate_modifica_alocarea_altcuiva(api: SupabaseApi, budget_of, make_user):
    data = budget_of()
    api.write(
        "PATCH", "budget_categories", api.user_headers(make_user()), {"allocated": 999}, f"id=eq.{data['category']['id']}"
    )
    row = api.admin_rows("budget_categories", f"select=allocated&id=eq.{data['category']['id']}")[0]
    assert float(row["allocated"]) == 100


def test_nu_poate_sterge_categoria_altcuiva(api: SupabaseApi, budget_of, make_user):
    data = budget_of()
    api.write("DELETE", "budget_categories", api.user_headers(make_user()), None, f"id=eq.{data['category']['id']}")
    assert api.admin_rows("budget_categories", f"select=id&id=eq.{data['category']['id']}") != []


def test_nu_poate_modifica_venitul_altcuiva(api: SupabaseApi, budget_of, make_user):
    data = budget_of()
    api.write("PATCH", "budgets", api.user_headers(make_user()), {"income": 999}, f"id=eq.{data['budget']['id']}")
    row = api.admin_rows("budgets", f"select=income&id=eq.{data['budget']['id']}")[0]
    assert float(row["income"]) == 1000


def test_nu_poate_adauga_categorie_in_bugetul_altcuiva(api: SupabaseApi, budget_of, make_user):
    data = budget_of()
    response = api.write(
        "POST",
        "budget_categories",
        api.user_headers(make_user()),
        {"budget_id": data["budget"]["id"], "name": "Intrus", "group": "dorinte", "allocated": 0, "position": 2},
    )
    assert response.status_code >= 400
    names = [r["name"] for r in api.admin_rows("budget_categories", f"select=name&budget_id=eq.{data['budget']['id']}")]
    assert "Intrus" not in names
