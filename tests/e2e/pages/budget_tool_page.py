"""Simulatorul de buget, instrumentul Nivelului 1 (/nivel/1/instrument, #15)."""

import re

from playwright.sync_api import Locator, Page, expect

from e2e.pages.base_page import BasePage

FIELDS = {
    "income": "Venit lunar",
    "rent": "Chirie",
    "utilities": "Utilități / facturi",
    "food": "Mâncare",
    "transport": "Transport",
    "other": "Alte cheltuieli",
}


class BudgetToolPage(BasePage):
    def __init__(self, page: Page, level_id: int = 1):
        super().__init__(page)
        self.level_id = level_id
        self.path = f"/nivel/{level_id}/instrument"

    @property
    def title(self) -> Locator:
        return self.heading("Simulatorul de buget lunar")

    def field(self, key: str) -> Locator:
        return self.page.get_by_label(FIELDS[key], exact=True)

    def fill(self, **amounts: str) -> None:
        for key, value in amounts.items():
            self.field(key).fill(value)

    @property
    def balance(self) -> Locator:
        """Suma de sub „Sold rămas”, ex. „1.300 lei”."""
        return self.page.get_by_text(re.compile(r"^[-−]?[\d.]+(,\d+)? lei$"))

    def add_unexpected(self, name: str, amount: str) -> None:
        self.page.get_by_role("button", name="Ce se poate întâmpla?").click()
        self.page.get_by_label("Cheltuială neprevăzută").select_option(name)
        self.page.get_by_label("Cât te-a costat?").fill(amount)

    def remove_unexpected(self) -> None:
        self.page.get_by_role("button", name="Renunță la cheltuială").click()

    def finish(self) -> None:
        self.page.get_by_role("button", name="Am terminat").click()
        expect(self.page.get_by_text("Progresul a fost salvat.")).to_be_visible()

    @property
    def back_to_level(self) -> Locator:
        return self.page.get_by_role("link", name="Înapoi la nivel")
