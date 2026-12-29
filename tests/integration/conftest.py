import pytest

from support.supabase_api import QaUser, SupabaseApi


def pytest_collection_modifyitems(items):
    for item in items:
        if "integration" in item.path.parts:
            item.add_marker(pytest.mark.integration)


@pytest.fixture(scope="session")
def level_1(api: SupabaseApi) -> dict:
    return api.admin_rows("levels", "select=id,title,position&position=eq.1")[0]


@pytest.fixture
def user_with_activity(api: SupabaseApi, make_user, level_1) -> QaUser:
    """Un utilizator cu câte un rând în fiecare tabel cu date personale (scris ca serverul)."""
    user = make_user()
    level_id = level_1["id"]
    lesson = api.admin_rows("lessons", f"select=id&level_id=eq.{level_id}&limit=1")[0]
    question = api.admin_rows("questions", f"select=id&level_id=eq.{level_id}&limit=1")[0]

    api.admin_insert("user_progress", {"user_id": user.id, "lesson_id": lesson["id"], "completed": True})
    api.admin_insert(
        "level_progress", {"user_id": user.id, "level_id": level_id, "practice_done_at": "2026-12-01T10:00:00Z"}
    )
    attempt = api.admin_insert("quiz_attempts", {"user_id": user.id, "type": "practice", "level_id": level_id})
    api.admin_insert(
        "attempt_answers",
        {"attempt_id": attempt["id"], "question_id": question["id"], "selected": [1], "is_correct": False},
    )
    api.admin_insert(
        "wrong_answers",
        {"user_id": user.id, "attempt_id": attempt["id"], "question_id": question["id"], "given_answer": "[1]"},
    )
    # După #48, attempt_answers se citește doar pentru încercări încheiate. Răspunsurile se
    # inserează cât încercarea e deschisă (triggerul le respinge după `finished_at`), apoi o finalizăm.
    api.write(
        "PATCH", "quiz_attempts", api.admin_headers(), {"finished_at": "2026-12-01T10:05:00Z"}, f"id=eq.{attempt['id']}"
    )
    return user
