"""Examenul: testul de nivel (#87) și examenul final (#91).

Ecranele nu există încă. Testele verifică singure dacă adresa răspunde și sunt sărite
până atunci; când ecranul apare, încep să ruleze fără altă modificare.
"""

import pytest
from playwright.sync_api import Page, expect

from e2e.pages.exam_page import ExamPage, LevelTestPage
from e2e.pages.components.question_card import QuestionCard


def test_pagina_examen_se_deschide(logged_in_page: Page):
    exam = ExamPage(logged_in_page).open()
    expect(exam.title).to_be_visible()
    exam.assert_no_horizontal_scroll()


def test_testul_de_nivel_nu_arata_corectul_inainte_de_final(logged_in_page: Page):
    """TC-11-06 și AGENTS.md §7: fără feedback și explicații până la finalizare."""
    test_page = LevelTestPage(logged_in_page, 1)
    if not test_page.exists():
        pytest.skip("Ecranul testului de nivel (#87) nu există încă.")
    card = QuestionCard(logged_in_page)
    expect(logged_in_page.get_by_text("Întrebarea 1 din 10")).to_be_visible()
    card.choose([logged_in_page.get_by_role("checkbox").first.inner_text() or ""])
    card.submit()
    expect(card.feedback).to_have_count(0)
