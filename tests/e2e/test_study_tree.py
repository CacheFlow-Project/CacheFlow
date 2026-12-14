"""Traseul de studiu pentru un cont nou (#4: TC-04-01, 04, 05, 07)."""

import re

import pytest
from playwright.sync_api import Page, expect

from e2e.pages.level_page import LevelPage
from e2e.pages.study_page import StudyPage
from support import content


@pytest.mark.mobile
def test_cont_nou_vede_4_niveluri_si_doar_primul_e_deschis(logged_in_page: Page):
    study = StudyPage(logged_in_page).open()
    expect(study.summary).to_have_text("Nivelurile se deschid pe rând. Ai studiat 0 din 4.")
    expect(study.levels).to_have_count(4)
    for data in content.all_levels():
        expect(study.level(data["position"])).to_contain_text(data["title"])
    expect(study.badge(1, "open")).to_be_visible()
    for number in (2, 3, 4):
        expect(study.badge(number, "locked")).to_be_visible()
        expect(study.level_link(number)).to_have_count(0)
    study.assert_no_horizontal_scroll()


def test_nivelul_curent_arata_cei_3_pasi(logged_in_page: Page):
    study = StudyPage(logged_in_page).open()
    current = study.level(1)
    for title in ("Lecții video", "Exersare", "Instrument"):
        expect(current.get_by_role("link", name=re.compile(rf"^{title}"))).to_be_visible()
    expect(current.get_by_role("link", name="Continuă: lecții video")).to_be_visible()


@pytest.mark.parametrize("level_id", [2, 3, 4])
def test_nivel_blocat_deschis_din_adresa(logged_in_page: Page, level_id: int):
    level = LevelPage(logged_in_page, level_id).open()
    expect(level.locked_message).to_be_visible()


@pytest.mark.parametrize("step", ["lectii", "exersare", "instrument"])
def test_pasii_unui_nivel_blocat_duc_la_pagina_nivelului(logged_in_page: Page, step: str):
    logged_in_page.goto(f"/nivel/2/{step}")
    logged_in_page.wait_for_url("**/nivel/2")
    expect(LevelPage(logged_in_page, 2).locked_message).to_be_visible()


@pytest.mark.mobile
@pytest.mark.parametrize("path", ["/", "/nivel", "/nivel/1", "/nivel/1/lectii", "/nivel/1/exersare", "/nivel/1/instrument", "/examen"])
def test_fara_derulare_laterala_pe_telefon(logged_in_page: Page, path: str):
    page = StudyPage(logged_in_page)
    page.path = path
    page.open()
    page.page.wait_for_load_state("networkidle")
    page.assert_no_horizontal_scroll()
