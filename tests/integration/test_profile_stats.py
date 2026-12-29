"""Statisticile de profil (#97): numărarea răspunsurilor din backend/profile-stats.ts, pe baza reală."""

from support.supabase_api import QaUser, SupabaseApi


def _attempt(api: SupabaseApi, user: QaUser, level_1: dict, results: list[bool], finished: bool) -> list[int]:
    """O încercare cu răspunsurile date. Se încheie la final: triggerul respinge răspunsuri după."""
    rows = api.admin_rows("questions", f"select=id&level_id=eq.{level_1['id']}&order=id&limit={len(results)}")
    ids = [row["id"] for row in rows]
    attempt = api.admin_insert("quiz_attempts", {"user_id": user.id, "type": "level_test", "level_id": level_1["id"]})
    for question_id, is_correct in zip(ids, results, strict=True):
        api.admin_insert(
            "attempt_answers",
            {"attempt_id": attempt["id"], "question_id": question_id, "selected": [0], "is_correct": is_correct},
        )
    if finished:
        api.write(
            "PATCH", "quiz_attempts", api.admin_headers(), {"finished_at": "2026-12-01T10:05:00Z"}, f"id=eq.{attempt['id']}"
        ).raise_for_status()
    return ids


def _count(api: SupabaseApi, reader: QaUser, owner: QaUser, ids: list[int], extra: str = "") -> int:
    """Aceeași interogare ca în countAnswers."""
    query = (
        "select=id,quiz_attempts!inner(user_id,finished_at)"
        f"&quiz_attempts.user_id=eq.{owner.id}&quiz_attempts.finished_at=not.is.null"
        f"&question_id=in.({','.join(map(str, ids))}){extra}"
    )
    response = api.select("attempt_answers", api.user_headers(reader), query)
    assert response.status_code == 200, response.text
    return len(response.json())


def test_numara_raspunsurile_din_incercarile_incheiate(api: SupabaseApi, make_user, level_1):
    user = make_user()
    ids = _attempt(api, user, level_1, [True, True, False], finished=True)
    assert _count(api, user, user, ids) == 3
    assert _count(api, user, user, ids, "&is_correct=eq.true") == 2


def test_testul_neincheiat_nu_schimba_rata(api: SupabaseApi, make_user, level_1):
    user = make_user()
    ids = _attempt(api, user, level_1, [True, False], finished=False)
    assert _count(api, user, user, ids) == 0


def test_alt_utilizator_nu_vede_raspunsurile(api: SupabaseApi, make_user, level_1):
    owner = make_user()
    ids = _attempt(api, owner, level_1, [True], finished=True)
    assert _count(api, make_user(), owner, ids) == 0
