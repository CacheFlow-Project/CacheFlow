"""Simulatorul de buget (#15: TC-15-02…04, 11, 12)."""

import re

import pytest
from playwright.sync_api import Page, expect

from e2e.pages.budget_tool_page import BudgetToolPage
from e2e.pages.level_page import LevelPage

EXPENSES = {"rent": "2000", "utilities": "400", "food": "800", "transport": "300", "other": "200"}


@pytest.mark.mobile
@pytest.mark.parametrize(
    ("income", "balance", "negative"),
    [("5000", "1.300 lei", False), ("3700", "0 lei", False), ("3000", "-700 lei", True)],
)
def test_soldul_ramas(logged_in_page: Page, income: str, balance: str, negative: bool):
    tool = BudgetToolPage(logged_in_page).open()
    expect(tool.title).to_be_visible()
    tool.fill(income=income, **EXPENSES)
    expect(tool.balance).to_have_text(re.compile("^" + balance.replace("-", "[-−]") + "$"))
    red = re.compile(r"\btext-wrong\b")
    if negative:
        expect(tool.balance).to_have_class(red)
    else:
        expect(tool.balance).not_to_have_class(red)
    tool.assert_no_horizontal_scroll()


def test_campurile_goale_dau_0(logged_in_page: Page):
    tool = BudgetToolPage(logged_in_page).open()
    expect(tool.balance).to_have_text("0 lei")


def test_literele_si_minusul_nu_se_pot_introduce(logged_in_page: Page):
    tool = BudgetToolPage(logged_in_page).open()
    tool.field("income").press_sequentially("-12a3")
    expect(tool.field("income")).to_have_value("123")


def test_cheltuiala_neprevazuta_scade_din_sold(logged_in_page: Page):
    tool = BudgetToolPage(logged_in_page).open()
    tool.fill(income="5000", **EXPENSES)
    tool.add_unexpected("Reparație", "1500")
    expect(tool.balance).to_have_text(re.compile(r"^[-−]200 lei$"))
    tool.remove_unexpected()
    expect(tool.balance).to_have_text("1.300 lei")


def test_am_terminat_bifeaza_instrumentul(logged_in_page: Page):
    tool = BudgetToolPage(logged_in_page).open()
    tool.finish()
    tool.back_to_level.click()
    level = LevelPage(logged_in_page, 1)
    logged_in_page.wait_for_url("**/nivel/1")
    expect(level.step_done("tool")).to_be_visible()
    expect(level.steps_done).to_have_text("1 din 3 pași terminați")
