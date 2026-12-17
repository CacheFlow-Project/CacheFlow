"""Conturi și protecția ecranelor (#53, #139, TC-07-10)."""

import re
import uuid

import pytest
from playwright.sync_api import Page, expect

from e2e.pages.home_page import HomePage
from e2e.pages.login_page import LoginPage
from e2e.pages.register_page import RegisterPage
from e2e.pages.start_page import StartPage
from support.supabase_api import TEST_PASSWORD, QaUser, SupabaseApi


@pytest.mark.mobile
def test_inregistrarea_duce_direct_acasa(page: Page, api: SupabaseApi):
    suffix = uuid.uuid4().hex[:10]
    email = f"qa+{suffix}@example.test"
    start = StartPage(page).open()
    expect(start.title).to_be_visible()
    start.go_to_register()
    try:
        RegisterPage(page).register(f"qa_{suffix}", email, TEST_PASSWORD)
        home = HomePage(page)
        expect(home.title).to_be_visible()
        expect(home.studied_summary).to_have_text("Ai studiat 0 din 4 niveluri.")
        home.assert_no_horizontal_scroll()
    finally:
        api.delete_user(api.user_id(email))


def test_parolele_diferite_nu_trimit_formularul(page: Page):
    register = RegisterPage(page).open()
    register.fill("qa_diferite", "qa+diferite@example.test", TEST_PASSWORD, "alta-parola-123")
    register.submit()
    expect(page.get_by_label("Confirmă parola")).to_have_attribute("aria-invalid", "true")
    expect(page).to_have_url(re.compile(r"/inregistrare$"))


def test_parola_gresita_arata_mesaj(page: Page, new_user: QaUser):
    login = LoginPage(page).open()
    login.fill(new_user.email, "parola-gresita-000")
    login.submit()
    expect(login.form_error).to_have_text("Email sau parolă greșite.")
    expect(page).to_have_url(re.compile(r"/login$"))


def test_logarea_si_deconectarea(page: Page, new_user: QaUser):
    StartPage(page).open().go_to_login()
    LoginPage(page).login(new_user.email, TEST_PASSWORD)
    home = HomePage(page)
    expect(home.title).to_be_visible()
    home.header.logout()
    expect(StartPage(page).title).to_be_visible()
    # După deconectare, Acasă nu mai e accesibil.
    home.open()
    expect(page).to_have_url(re.compile(r"/start$"))


@pytest.mark.parametrize("path", ["/", "/nivel", "/nivel/1", "/nivel/1/lectii", "/nivel/1/exersare", "/examen"])
def test_ecranele_protejate_trimit_la_start_fara_cont(page: Page, path: str):
    page.goto(path)
    page.wait_for_url("**/start")
    expect(StartPage(page).title).to_be_visible()
