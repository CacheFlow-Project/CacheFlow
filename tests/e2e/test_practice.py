"""Exersarea (#9, #10: TC-09-02…05, TC-10-12; regula 9/10 din AGENTS.md §7 și §10)."""

import re

import pytest
from playwright.sync_api import Page, Response, expect

from e2e.pages.level_page import LevelPage
from e2e.pages.practice_page import PracticePage
from support import content
from support.supabase_api import QaUser, SupabaseApi


def ascii_only(text: str) -> str:
    """Textul fără caracterele non-ASCII.

    Playwright raportează corpul răspunsurilor Server Actions (fără charset declarat)
    cu diacriticele decodate greșit. Fără diacritice, textul rămâne comparabil oricum.
    """
    return re.sub(r"[^\x00-\x7f]+", "", text)


@pytest.mark.mobile
def test_raspuns_corect_arata_corect_si_explicatia(logged_in_page: Page):
    practice = PracticePage(logged_in_page, 1).open()
    total = practice.start()
    assert total == 10
    question = practice.answer_current(correctly=True)
    expect(practice.card.feedback).to_contain_text(content.question(question)["explanation"])
    for option in content.correct_options(question):
        expect(practice.card.option(option)).to_be_checked()
    expect(practice.card.next_button).to_be_visible()
    practice.assert_no_horizontal_scroll()


def test_raspuns_gresit_arata_gresit_si_explicatia(logged_in_page: Page):
    practice = PracticePage(logged_in_page, 1).open()
    practice.start()
    question = practice.answer_current(correctly=False)
    expect(practice.card.feedback).to_contain_text(content.question(question)["explanation"])


def test_trimite_e_dezactivat_fara_nicio_bifa(logged_in_page: Page):
    practice = PracticePage(logged_in_page, 1).open()
    practice.start()
    expect(practice.card.submit_button).to_be_disabled()


def test_raspunsul_corect_nu_ajunge_in_browser_inainte_de_trimitere(logged_in_page: Page):
    """TC-11-06: corectul și explicația vin de pe server abia după „Trimite”."""
    bodies: list[str] = []

    def record(response: Response) -> None:
        if response.request.method == "POST":
            try:
                bodies.append(ascii_only(response.text()))
            except Exception:  # răspunsuri fără corp (redirect etc.)
                pass

    logged_in_page.on("response", record)
    practice = PracticePage(logged_in_page, 1).open()
    practice.start()
    question = content.question(practice.card.question_text)

    explanation = ascii_only(question["explanation"])
    before = "\n".join(bodies) + ascii_only(logged_in_page.content())
    assert explanation not in before
    assert "correct_answers" not in before and "correctAnswers" not in before

    # Control: după trimitere, explicația sosește chiar prin rețea, deci verificarea de mai sus vede ce trebuie.
    with logged_in_page.expect_response(lambda response: response.request.method == "POST") as answer:
        practice.answer_current(correctly=True)
    expect(practice.card.feedback).to_contain_text(question["explanation"])
    assert explanation in ascii_only(answer.value.text())


@pytest.mark.parametrize("correct_count", [9, 8])
def test_scorul_final(logged_in_page: Page, api: SupabaseApi, new_user: QaUser, correct_count: int):
    practice = PracticePage(logged_in_page, 1).open()
    practice.complete(correct_count)
    expect(practice.score).to_have_text(f"{correct_count}/10")
    expect(practice.continue_to_tool).to_be_visible()
    # Scorul e calculat și salvat pe server (TC-07-06/07).
    attempts = api.admin_rows(
        "quiz_attempts", f"select=score,total_questions,type,finished_at&user_id=eq.{new_user.id}"
    )
    assert len(attempts) == 1
    assert attempts[0]["type"] == "practice"
    assert attempts[0]["score"] == correct_count and attempts[0]["total_questions"] == 10
    assert attempts[0]["finished_at"] is not None
    wrong = api.admin_rows("wrong_answers", f"select=question_id&user_id=eq.{new_user.id}")
    assert len(wrong) == 10 - correct_count


def test_exersarea_terminata_bifeaza_pasul(logged_in_page: Page):
    practice = PracticePage(logged_in_page, 1).open()
    practice.complete(correct_count=10)
    expect(practice.page.get_by_text("Bravo! Ai răspuns corect la toate întrebările.")).to_be_visible()
    level = LevelPage(logged_in_page, 1).open()
    expect(level.step_done("practice")).to_be_visible()
