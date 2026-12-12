"""Row Level Security, cu doi utilizatori: lista din TESTING.md, automatizată (TC-07-09, #151)."""

import pytest

from support.supabase_api import QaUser, SupabaseApi

PERSONAL_TABLES = ["profiles", "user_progress", "level_progress", "quiz_attempts", "attempt_answers", "wrong_answers"]


def owner_filter(table: str, user: QaUser) -> str:
    """Filtrul pentru rândurile unui anumit utilizator în fiecare tabel."""
    if table == "profiles":
        return f"id=eq.{user.id}"
    if table == "attempt_answers":
        return f"quiz_attempts!inner(user_id)&quiz_attempts.user_id=eq.{user.id}"
    return f"user_id=eq.{user.id}"


def visible_rows(api: SupabaseApi, table: str, headers: dict, owner: QaUser) -> list[dict]:
    """Rândurile lui `owner` pe care le poate citi cel care trimite `headers`."""
    query = owner_filter(table, owner)
    if table == "attempt_answers":
        query = f"select=id,{query}"
    else:
        query = f"select=*&{query}"
    response = api.select(table, headers, query)
    # Un refuz (401/403) e la fel de bun ca o listă goală: datele nu ajung în browser.
    return response.json() if response.status_code == 200 else []


@pytest.mark.parametrize("table", PERSONAL_TABLES)
def test_utilizatorul_isi_vede_propriile_date(api: SupabaseApi, user_with_activity: QaUser, table: str):
    """Control pozitiv: fără el, o listă goală la celelalte teste n-ar dovedi nimic."""
    assert len(visible_rows(api, table, api.user_headers(user_with_activity), user_with_activity)) >= 1


@pytest.mark.parametrize("table", PERSONAL_TABLES)
def test_alt_utilizator_nu_vede_datele(api: SupabaseApi, user_with_activity: QaUser, make_user, table: str):
    other = make_user()
    assert visible_rows(api, table, api.user_headers(other), user_with_activity) == []


@pytest.mark.parametrize("table", PERSONAL_TABLES)
def test_vizitatorul_fara_cont_nu_vede_nimic(api: SupabaseApi, user_with_activity: QaUser, table: str):
    assert visible_rows(api, table, api.anon_headers(), user_with_activity) == []


def test_nu_poate_modifica_profilul_altcuiva(api: SupabaseApi, user_with_activity: QaUser, make_user):
    other = make_user()
    api.write(
        "PATCH", "profiles", api.user_headers(other), {"username": "furat"}, f"id=eq.{user_with_activity.id}"
    )
    profile = api.admin_rows("profiles", f"select=username&id=eq.{user_with_activity.id}")[0]
    assert profile["username"] == user_with_activity.username


def test_nu_poate_scrie_un_rezultat_fals(api: SupabaseApi, make_user, level_1):
    """Scorul se scrie doar de server: nici pentru sine, utilizatorul nu poate insera o încercare."""
    user = make_user()
    response = api.write(
        "POST",
        "quiz_attempts",
        api.user_headers(user),
        {"user_id": user.id, "type": "final_exam", "score": 20, "total_questions": 20, "passed": True},
    )
    assert response.status_code >= 400
    assert api.admin_rows("quiz_attempts", f"select=id&user_id=eq.{user.id}") == []


def test_nu_isi_poate_marca_singur_nivelul_studiat(api: SupabaseApi, user_with_activity: QaUser, level_1):
    api.write(
        "PATCH",
        "level_progress",
        api.user_headers(user_with_activity),
        {"studied_at": "2026-12-01T10:00:00Z", "tool_done_at": "2026-12-01T10:00:00Z"},
        f"user_id=eq.{user_with_activity.id}",
    )
    row = api.admin_rows("level_progress", f"select=studied_at,tool_done_at&user_id=eq.{user_with_activity.id}")[0]
    assert row == {"studied_at": None, "tool_done_at": None}


def test_nu_isi_poate_bifa_singur_lectiile(api: SupabaseApi, make_user, level_1):
    user = make_user()
    lesson = api.admin_rows("lessons", f"select=id&level_id=eq.{level_1['id']}&limit=1")[0]
    response = api.write(
        "POST", "user_progress", api.user_headers(user), {"user_id": user.id, "lesson_id": lesson["id"], "completed": True}
    )
    assert response.status_code >= 400
    assert api.admin_rows("user_progress", f"select=id&user_id=eq.{user.id}") == []


def test_nu_poate_afla_progresul_altcuiva_prin_functie(api: SupabaseApi, user_with_activity: QaUser, make_user, level_1):
    """is_level_studied primește id-ul utilizatorului ca parametru; RLS trebuie să-l protejeze."""
    api.write(
        "PATCH",
        "level_progress",
        api.admin_headers(),
        {"tool_done_at": "2026-12-01T10:00:00Z"},
        f"user_id=eq.{user_with_activity.id}",
    )
    lessons = api.admin_rows("lessons", f"select=id&level_id=eq.{level_1['id']}")
    for lesson in lessons[1:]:
        api.admin_insert("user_progress", {"user_id": user_with_activity.id, "lesson_id": lesson["id"], "completed": True})
    params = {"p_user_id": user_with_activity.id, "p_level_id": level_1["id"]}
    assert api.rpc("is_level_studied", api.admin_headers(), params).json() is True
    other = make_user()
    assert api.rpc("is_level_studied", api.user_headers(other), params).json() is False
