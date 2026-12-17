"""Nivelul e studiat doar cu toate lecțiile, exersarea și instrumentul (#78)."""

from support.supabase_api import SupabaseApi

DONE = "2026-12-01T10:00:00Z"


def studied(api: SupabaseApi, user_id: str, level_id: int) -> bool:
    response = api.rpc("is_level_studied", api.admin_headers(), {"p_user_id": user_id, "p_level_id": level_id})
    assert response.status_code == 200, response.text
    return response.json()


def test_nivelul_devine_studiat_doar_cu_toti_pasii(api: SupabaseApi, make_user, level_1):
    user, level_id = make_user(), level_1["id"]
    lessons = api.admin_rows("lessons", f"select=id&level_id=eq.{level_id}")
    assert len(lessons) >= 2, "testul are nevoie de cel puțin 2 lecții"

    assert studied(api, user.id, level_id) is False

    api.admin_insert("level_progress", {"user_id": user.id, "level_id": level_id, "practice_done_at": DONE, "tool_done_at": DONE})
    assert studied(api, user.id, level_id) is False, "fără lecții"

    api.admin_insert("user_progress", {"user_id": user.id, "lesson_id": lessons[0]["id"], "completed": True})
    assert studied(api, user.id, level_id) is False, "doar o parte din lecții"

    for lesson in lessons[1:]:
        api.admin_insert("user_progress", {"user_id": user.id, "lesson_id": lesson["id"], "completed": True})
    assert studied(api, user.id, level_id) is True


def test_fara_instrument_nivelul_nu_e_studiat(api: SupabaseApi, make_user, level_1):
    user, level_id = make_user(), level_1["id"]
    for lesson in api.admin_rows("lessons", f"select=id&level_id=eq.{level_id}"):
        api.admin_insert("user_progress", {"user_id": user.id, "lesson_id": lesson["id"], "completed": True})
    api.admin_insert("level_progress", {"user_id": user.id, "level_id": level_id, "practice_done_at": DONE})
    assert studied(api, user.id, level_id) is False
