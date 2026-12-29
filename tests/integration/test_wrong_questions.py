"""„Întrebările mele greșite” (#88): interogările folosite de backend/wrong-questions.ts, pe baza reală."""

import pytest

from support.supabase_api import QaUser, SupabaseApi

# Aceeași interogare ca în getVisibleIds: greșeala împreună cu starea încercării.
UNRESOLVED = "select=question_id,quiz_attempts!inner(type,finished_at)&resolved_at=is.null"


@pytest.fixture
def mistake(api: SupabaseApi, make_user, level_1) -> dict:
    """O greșeală nerezolvată, dintr-o exersare."""
    user = make_user()
    question = api.admin_rows("questions", f"select=id&level_id=eq.{level_1['id']}&limit=1")[0]
    attempt = api.admin_insert("quiz_attempts", {"user_id": user.id, "type": "practice", "level_id": level_1["id"]})
    row = {"user_id": user.id, "attempt_id": attempt["id"], "question_id": question["id"], "given_answer": "[1]"}
    api.admin_insert("wrong_answers", row)
    return {"user": user, "question_id": question["id"], "row": row}


def unresolved(api: SupabaseApi, user: QaUser) -> list[dict]:
    response = api.select("wrong_answers", api.user_headers(user), UNRESOLVED)
    assert response.status_code == 200, response.text
    return response.json()


def resolve(api: SupabaseApi, mistake: dict) -> None:
    response = api.write(
        "PATCH",
        "wrong_answers",
        api.admin_headers(),
        {"resolved_at": "2026-12-01T10:00:00Z"},
        f"user_id=eq.{mistake['user'].id}&question_id=eq.{mistake['question_id']}&resolved_at=is.null",
    )
    response.raise_for_status()


def test_greseala_vine_cu_starea_incercarii(api: SupabaseApi, mistake):
    assert unresolved(api, mistake["user"]) == [
        {"question_id": mistake["question_id"], "quiz_attempts": {"type": "practice", "finished_at": None}}
    ]


def test_greseala_rezolvata_iese_din_lista(api: SupabaseApi, mistake):
    resolve(api, mistake)
    assert unresolved(api, mistake["user"]) == []


def test_intrebarea_gresita_din_nou_revine_in_lista(api: SupabaseApi, mistake):
    resolve(api, mistake)
    api.admin_insert("wrong_answers", mistake["row"])
    assert len(unresolved(api, mistake["user"])) == 1


def test_alt_utilizator_nu_vede_greseala(api: SupabaseApi, mistake, make_user):
    assert unresolved(api, make_user()) == []


def test_utilizatorul_nu_isi_poate_rezolva_singur_greseala(api: SupabaseApi, mistake):
    """Rezolvarea se face doar pe server, după verificarea răspunsului."""
    user = mistake["user"]
    api.write(
        "PATCH", "wrong_answers", api.user_headers(user), {"resolved_at": "2026-12-01T10:00:00Z"}, f"user_id=eq.{user.id}"
    )
    assert len(unresolved(api, user)) == 1
