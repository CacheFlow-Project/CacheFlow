"""Traseul de studiu (/nivel): cele 4 niveluri și pașii nivelului curent."""

import re

from playwright.sync_api import Locator

from e2e.pages.base_page import BasePage

# Eticheta nivelului, așa cum o afișează StatusBadge (lib/levels.ts, LEVEL_BADGE).
BADGES = {"locked": "Blocat", "open": "Deschis", "studied": "Studiat"}


class StudyPage(BasePage):
    path = "/nivel"

    @property
    def summary(self) -> Locator:
        return self.page.get_by_text(re.compile(r"Ai studiat \d+ din \d+\."))

    @property
    def levels(self) -> Locator:
        return self.page.get_by_role("main").get_by_role("listitem").filter(
            has=self.page.get_by_text(re.compile(r"^Nivelul \d+(, ești aici)?$"))
        )

    def level(self, number: int) -> Locator:
        return self.page.get_by_role("listitem").filter(
            has=self.page.get_by_text(re.compile(rf"^Nivelul {number}(, ești aici)?$"))
        )

    def badge(self, number: int, state: str) -> Locator:
        return self.level(number).get_by_text(BADGES[state], exact=True)

    def level_link(self, number: int) -> Locator:
        """Linkul spre pagina nivelului; există doar la nivelurile deschise sau studiate."""
        return self.level(number).locator(f'a[href="/nivel/{number}"]')
