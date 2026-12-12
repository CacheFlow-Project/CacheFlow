"""Înregistrarea creează profilul automat (#45); numele de utilizator e unic (#53)."""

import uuid

import pytest

from support.supabase_api import TEST_PASSWORD, SupabaseApi


def sign_up(api: SupabaseApi, username: str):
    email = f"qa+{uuid.uuid4().hex[:10]}@example.test"
    return api.http.post(
        "/auth/v1/signup",
        headers=api.anon_headers(),
        json={"email": email, "password": TEST_PASSWORD, "data": {"username": username}},
    )


def test_inregistrarea_creeaza_profilul(api: SupabaseApi):
    username = f"qa_{uuid.uuid4().hex[:8]}"
    response = sign_up(api, username)
    assert response.status_code == 200, response.text
    user_id = response.json()["user"]["id"]
    try:
        assert api.admin_rows("profiles", f"select=username&id=eq.{user_id}") == [{"username": username}]
        # Fără confirmare pe email (#139), înregistrarea deschide direct sesiunea.
        assert "access_token" in response.json(), "confirmarea pe email trebuie să fie oprită (#139)"
    finally:
        api.delete_user(user_id)


def test_numele_de_utilizator_dublat_e_refuzat(api: SupabaseApi, make_user):
    existing = make_user()
    response = sign_up(api, existing.username)
    assert response.status_code >= 400
    assert "profiles_username_key" in response.text or "database error" in response.text.lower()


@pytest.mark.xfail(
    strict=True,
    reason=(
        "BUG: backend/auth.ts recunoaște numele dublat doar după „Database error saving new user”, "
        "dar GoTrue v2.199 trimite eroarea reală (profiles_username_key). Utilizatorul vede "
        "„A apărut o eroare” în loc de „Numele de utilizator este deja folosit.”"
    ),
)
def test_mesajul_pentru_nume_dublat_e_recunoscut_de_aplicatie(api: SupabaseApi, make_user):
    existing = make_user()
    response = sign_up(api, existing.username)
    # Aceeași verificare ca translateAuthError din backend/auth.ts.
    assert "database error saving new user" in response.json().get("message", "").lower()
