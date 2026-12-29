"""Examenul final (#90): scorul și promovarea calculate de `finish_attempt`, pe baza reală."""

import pytest

from support.supabase_api import SupabaseApi


def _finish_exam(api: SupabaseApi, user, correct: int, wrong: int, reason: str) -> dict:
    """Un examen cu 20 de întrebări servite și răspunsurile date, încheiat ca de server."""
    questions = [row["id"] for row in api.admin_rows("questions", "select=id&limit=20")]
    assert len(questions) == 20
    attempt = api.admin_insert(
        "quiz_attempts", {"user_id": user.id, "type": "final_exam", "question_ids": questions}
    )
    for index, question_id in enumerate(questions[: correct + wrong]):
        api.admin_insert(
            "attempt_answers",
            {
                "attempt_id": attempt["id"],
                "question_id": question_id,
                "selected": [0],
                "is_correct": index < correct,
            },
        )
    response = api.rpc(
        "finish_attempt",
        api.admin_headers(),
        {
            "p_attempt_id": attempt["id"],
            "p_user_id": user.id,
            "p_reason": reason,
            "p_test_total": 20,
            "p_pass_min": 18,
        },
    )
    assert response.status_code == 200, response.text
    return api.admin_rows("quiz_attempts", f"select=score,total_questions,passed,ended_reason&id=eq.{attempt['id']}")[0]


@pytest.mark.parametrize(
    ("correct", "wrong", "reason", "passed"),
    [
        (18, 2, "completed", True),
        (17, 2, "completed", False),
        (18, 0, "timeout", False),
        (17, 3, "max_mistakes", False),
    ],
)
def test_promovarea_examenului(api: SupabaseApi, make_user, correct, wrong, reason, passed):
    assert _finish_exam(api, make_user(), correct, wrong, reason) == {
        "score": correct,
        "total_questions": 20,
        "passed": passed,
        "ended_reason": reason,
    }


def test_utilizatorul_nu_isi_poate_muta_termenul_limita(api: SupabaseApi, make_user):
    """Termenul e `started_at` + 25 de minute, deci `started_at` nu trebuie scris din browser."""
    user = make_user()
    attempt = api.admin_insert("quiz_attempts", {"user_id": user.id, "type": "final_exam"})
    query = f"id=eq.{attempt['id']}"
    api.write("PATCH", "quiz_attempts", api.user_headers(user), {"started_at": "2030-01-01T00:00:00Z"}, query)
    assert api.admin_rows("quiz_attempts", f"select=started_at&{query}")[0]["started_at"] == attempt["started_at"]
