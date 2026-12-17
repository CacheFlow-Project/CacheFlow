"""Schema produsă de migrații, rulate de la zero. Fiecare caz a fost o eroare reală pe producție."""

import pytest

from support.supabase_api import SupabaseApi

COLUMNS = [
    ("lessons", "video_url,duration_sec"),  # „column lessons.video_url does not exist”
    ("quiz_attempts", "question_ids,type,level_id,finished_at,passed,ended_reason"),
    ("questions", "external_id,level_id,correct_answers,explanation"),
    ("level_progress", "practice_done_at,tool_done_at,studied_at"),
    ("wrong_answers", "user_id,resolved_at,given_answer"),
]


@pytest.mark.parametrize(("table", "columns"), COLUMNS, ids=[table for table, _ in COLUMNS])
def test_coloanele_folosite_de_aplicatie_exista(api: SupabaseApi, table: str, columns: str):
    response = api.select(table, api.admin_headers(), f"select={columns}&limit=1")
    assert response.status_code == 200, response.text


def test_incercarea_se_creeaza_fara_scor(api: SupabaseApi, make_user, level_1):
    """#178: încercarea se creează la început; scorul și totalul se scriu abia la final."""
    user = make_user()
    attempt = api.admin_insert("quiz_attempts", {"user_id": user.id, "type": "practice", "level_id": level_1["id"]})
    assert attempt["score"] == 0
    assert attempt["total_questions"] == 0
    assert attempt["finished_at"] is None
