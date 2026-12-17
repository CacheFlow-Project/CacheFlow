"""Ascunderea corectitudinii până la final (#48): răspunsurile se citesc doar după finalizare.

Acoperă cerința din review-ul #48 (#152): înainte de finalizare, SELECT pe `attempt_answers`
întoarce 0 rânduri; după finalizare, răspunsurile devin vizibile. Greșelile de la un test/examen
neîncheiat rămân ascunse, dar cele de la exersare se văd imediat. Testele lovesc direct API-ul
PostgREST, ca un browser, deci verifică politicile RLS din migrație (nu Server Actions).
"""

from support.supabase_api import QaUser, SupabaseApi


def _seed_attempt(api: SupabaseApi, user: QaUser, level_1: dict, attempt_type: str) -> dict:
    """Creează o încercare DESCHISĂ, cu un răspuns și o greșeală (scrise ca serverul)."""
    level_id = level_1["id"]
    question = api.admin_rows("questions", f"select=id&level_id=eq.{level_id}&limit=1")[0]
    attempt = api.admin_insert("quiz_attempts", {"user_id": user.id, "type": attempt_type, "level_id": level_id})
    # Triggerul respinge scrierea în attempt_answers după `finished_at`, deci inserăm cât e deschisă.
    api.admin_insert(
        "attempt_answers",
        {"attempt_id": attempt["id"], "question_id": question["id"], "selected": [1], "is_correct": False},
    )
    api.admin_insert(
        "wrong_answers",
        {"user_id": user.id, "attempt_id": attempt["id"], "question_id": question["id"], "given_answer": "[1]"},
    )
    return attempt


def _finish(api: SupabaseApi, attempt_id) -> None:
    api.write(
        "PATCH", "quiz_attempts", api.admin_headers(), {"finished_at": "2026-12-01T10:05:00Z"}, f"id=eq.{attempt_id}"
    )


def _own_rows(api: SupabaseApi, table: str, user: QaUser, attempt_id) -> list[dict]:
    """Rândurile pe care proprietarul le poate citi; un refuz (401/403) e ca o listă goală."""
    response = api.select(table, api.user_headers(user), f"select=id&attempt_id=eq.{attempt_id}")
    return response.json() if response.status_code == 200 else []


def test_raspunsurile_sunt_ascunse_in_timpul_testului(api: SupabaseApi, make_user, level_1):
    user = make_user()
    attempt = _seed_attempt(api, user, level_1, "level_test")
    assert _own_rows(api, "attempt_answers", user, attempt["id"]) == []


def test_raspunsurile_apar_dupa_finalizare(api: SupabaseApi, make_user, level_1):
    user = make_user()
    attempt = _seed_attempt(api, user, level_1, "level_test")
    _finish(api, attempt["id"])
    assert len(_own_rows(api, "attempt_answers", user, attempt["id"])) == 1


def test_greselile_din_test_sunt_ascunse_pana_la_final(api: SupabaseApi, make_user, level_1):
    user = make_user()
    attempt = _seed_attempt(api, user, level_1, "level_test")
    assert _own_rows(api, "wrong_answers", user, attempt["id"]) == []
    _finish(api, attempt["id"])
    assert len(_own_rows(api, "wrong_answers", user, attempt["id"])) == 1


def test_greselile_de_la_exersare_se_vad_imediat(api: SupabaseApi, make_user, level_1):
    user = make_user()
    attempt = _seed_attempt(api, user, level_1, "practice")
    # attempt_answers cere tot finalizare, dar greșelile de la exersare se văd imediat.
    assert _own_rows(api, "attempt_answers", user, attempt["id"]) == []
    assert len(_own_rows(api, "wrong_answers", user, attempt["id"])) == 1
