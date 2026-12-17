"""Fluxul complet al Nivelului 1 și păstrarea progresului (#42, TC-04-06, TC-07-04)."""

from playwright.sync_api import Page, expect

from e2e.pages.budget_tool_page import BudgetToolPage
from e2e.pages.home_page import HomePage
from e2e.pages.lessons_page import LessonsPage
from e2e.pages.level_page import LevelPage
from e2e.pages.login_page import LoginPage
from e2e.pages.practice_page import PracticePage
from e2e.pages.study_page import StudyPage
from support import content
from support.supabase_api import TEST_PASSWORD, QaUser


def test_nivelul_1_complet_deschide_nivelul_2_si_ramane_dupa_relogare(
    logged_in_page: Page, new_user: QaUser
):
    page = logged_in_page

    lessons = LessonsPage(page, 1).open()
    for lesson in content.level(1)["lessons"]:
        lessons.mark_watched(lesson["title"])

    # Cu 8/10 exersarea se bifează oricum: pragul 9/10 e doar pentru testul de nivel.
    PracticePage(page, 1).open().complete(correct_count=8)

    BudgetToolPage(page).open().finish()

    level = LevelPage(page, 1).open()
    expect(level.studied_banner).to_be_visible()
    expect(level.steps_done).to_have_text("3 din 3 pași terminați")

    study = StudyPage(page).open()
    expect(study.badge(1, "studied")).to_be_visible()
    expect(study.badge(2, "open")).to_be_visible()
    expect(study.badge(3, "locked")).to_be_visible()

    # Progresul rămâne după deconectare și o nouă logare.
    study.header.logout()
    LoginPage(page).open().login(new_user.email, TEST_PASSWORD)
    expect(HomePage(page).studied_summary).to_have_text("Ai studiat 1 din 4 niveluri.")
    study.open()
    expect(study.badge(1, "studied")).to_be_visible()
    expect(study.badge(2, "open")).to_be_visible()
    level_2 = LevelPage(page, 2).open()
    expect(level_2.locked_message).to_have_count(0)
    expect(level_2.steps_done).to_have_text("0 din 3 pași terminați")


def test_acasa_arata_pasul_urmator(logged_in_page: Page):
    home = HomePage(logged_in_page)
    expect(home.continue_link).to_have_text("Continuă: lecții video")
    home.continue_link.click()
    logged_in_page.wait_for_url("**/nivel/1/lectii")
