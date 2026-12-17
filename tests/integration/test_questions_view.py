"""Întrebările: răspunsurile corecte și explicațiile nu pot fi citite din browser (#145, TC-11-06)."""

from support.supabase_api import SupabaseApi


def test_tabela_questions_nu_se_citeste_din_browser(api: SupabaseApi, make_user):
    response = api.select("questions", api.user_headers(make_user()))
    assert response.status_code != 200 or response.json() == []


def test_questions_public_arata_intrebarile_fara_raspunsuri(api: SupabaseApi, make_user):
    response = api.select("questions_public", api.user_headers(make_user()))
    assert response.status_code == 200, response.text
    rows = response.json()
    assert len(rows) == len(api.admin_rows("questions", "select=id"))
    assert {"id", "level_id", "question_text", "options"} <= set(rows[0])
    for row in rows:
        assert "correct_answers" not in row and "explanation" not in row


def test_questions_public_nu_se_citeste_fara_cont(api: SupabaseApi):
    response = api.select("questions_public", api.anon_headers())
    assert response.status_code != 200 or response.json() == []


def test_prin_questions_public_nu_se_poate_scrie(api: SupabaseApi, make_user):
    headers = api.user_headers(make_user())
    question = api.admin_rows("questions", "select=id,question_text&limit=1")[0]
    count = len(api.admin_rows("questions", "select=id"))

    insert = api.write("POST", "questions_public", headers, {"level_id": 1, "question_text": "x", "options": ["a"]})
    update = api.write("PATCH", "questions_public", headers, {"question_text": "modificat"}, f"id=eq.{question['id']}")
    delete = api.write("DELETE", "questions_public", headers, query=f"id=eq.{question['id']}")

    assert insert.status_code >= 400 and update.status_code >= 400 and delete.status_code >= 400
    assert api.admin_rows("questions", f"select=question_text&id=eq.{question['id']}")[0] == {
        "question_text": question["question_text"]
    }
    assert len(api.admin_rows("questions", "select=id")) == count
