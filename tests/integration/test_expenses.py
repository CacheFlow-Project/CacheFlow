"""Cheltuielile lunii (#95): totalurile și interogările folosite de backend/expenses.ts, pe baza reală."""

import pytest

from support.supabase_api import SupabaseApi


@pytest.fixture
def budget(api: SupabaseApi, make_user) -> dict:
    """Un buget cu două categorii: Chirie (100 alocați) și Mâncare (50 alocați)."""
    user = make_user()
    row = api.admin_insert("budgets", {"user_id": user.id, "month": "2026-12-01", "income": 1000})
    categories = [
        api.admin_insert(
            "budget_categories",
            {"budget_id": row["id"], "name": name, "group": "nevoi", "allocated": allocated, "position": position},
        )
        for position, (name, allocated) in enumerate([("Chirie", 100), ("Mâncare", 50)], start=1)
    ]
    return {"user": user, "id": row["id"], "rent": categories[0]["id"], "food": categories[1]["id"]}


def spend(api: SupabaseApi, budget: dict, category_id: int, amount: float) -> dict:
    return api.admin_insert(
        "expenses",
        {"user_id": budget["user"].id, "category_id": category_id, "amount": amount, "spent_on": "2026-12-10"},
    )


def totals(api: SupabaseApi, budget: dict, user=None) -> tuple[list[dict], list[dict]]:
    headers = api.user_headers(user or budget["user"])
    body = {"p_budget_id": budget["id"]}
    summary = api.rpc("budget_summary", headers, body)
    overview = api.rpc("budget_overview", headers, body)
    assert summary.status_code == 200, summary.text
    assert overview.status_code == 200, overview.text
    return summary.json(), overview.json()


def test_totalurile_corespund_cu_cheltuielile(api: SupabaseApi, budget):
    spend(api, budget, budget["food"], 30.10)
    spend(api, budget, budget["food"], 30.20)
    summary, overview = totals(api, budget)
    by_name = {row["name"]: (float(row["spent"]), float(row["remaining"])) for row in summary}
    assert by_name == {"Chirie": (0, 100), "Mâncare": (60.3, -10.3)}
    assert float(overview[0]["total_spent"]) == 60.3
    assert float(overview[0]["total_remaining"]) == 939.7


def test_stergerea_unei_cheltuieli_actualizeaza_totalurile(api: SupabaseApi, budget):
    expense = spend(api, budget, budget["rent"], 40)
    api.write("DELETE", "expenses", api.admin_headers(), None, f"id=eq.{expense['id']}").raise_for_status()
    _, overview = totals(api, budget)
    assert float(overview[0]["total_spent"]) == 0


def test_alt_utilizator_nu_vede_totalurile(api: SupabaseApi, budget, make_user):
    spend(api, budget, budget["rent"], 40)
    assert totals(api, budget, make_user()) == ([], [])


def test_lista_lunii_se_filtreaza_dupa_buget(api: SupabaseApi, budget):
    """Aceeași interogare ca în getExpenses."""
    expense = spend(api, budget, budget["rent"], 40)
    query = "select=id,budget_categories!inner(budget_id)&budget_categories.budget_id=eq."
    headers = api.user_headers(budget["user"])
    own = api.select("expenses", headers, f"{query}{budget['id']}")
    assert own.status_code == 200, own.text
    assert [row["id"] for row in own.json()] == [expense["id"]]
    assert api.select("expenses", headers, f"{query}0").json() == []


def test_suma_zero_e_respinsa(api: SupabaseApi, budget):
    response = api.write(
        "POST",
        "expenses",
        api.admin_headers(),
        {"user_id": budget["user"].id, "category_id": budget["rent"], "amount": 0, "spent_on": "2026-12-10"},
    )
    assert response.status_code == 400


def test_cheltuiala_nu_intra_in_categoria_altcuiva(api: SupabaseApi, budget, make_user):
    response = api.write(
        "POST",
        "expenses",
        api.admin_headers(),
        {"user_id": make_user().id, "category_id": budget["rent"], "amount": 5, "spent_on": "2026-12-10"},
    )
    assert response.status_code == 400
