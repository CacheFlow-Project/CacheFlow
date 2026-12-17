"""Exersarea unui nivel (/nivel/<id>/exersare, #9, #10)."""

import re

from playwright.sync_api import Locator, Page, expect

from e2e.pages.base_page import BasePage
from e2e.pages.components.question_card import QuestionCard

COUNTER = re.compile(r"^Întrebarea (\d+) din (\d+)$")


class PracticePage(BasePage):
    def __init__(self, page: Page, level_id: int):
        super().__init__(page)
        self.level_id = level_id
        self.path = f"/nivel/{level_id}/exersare"
        self.card = QuestionCard(page)

    @property
    def start_button(self) -> Locator:
        return self.page.get_by_role("button", name="Începe exersarea")

    @property
    def counter(self) -> Locator:
        return self.page.get_by_text(COUNTER)

    @property
    def score(self) -> Locator:
        return self.page.get_by_text(re.compile(r"^\d+/\d+$"))

    @property
    def continue_to_tool(self) -> Locator:
        return self.page.get_by_role("link", name="Continuă la instrument")

    def start(self) -> int:
        """Pornește exersarea și întoarce numărul de întrebări."""
        self.start_button.click()
        expect(self.counter).to_have_text(COUNTER)
        match = COUNTER.match(self.counter.inner_text().strip())
        assert match and match.group(1) == "1"
        return int(match.group(2))

    def answer_current(self, correctly: bool) -> str:
        return self.card.answer(correctly)

    def next(self) -> None:
        self.card.next_button.click()

    def complete(self, correct_count: int) -> None:
        """Parcurge toată exersarea: primele `correct_count` răspunsuri corecte, restul greșite."""
        total = self.start()
        for number in range(1, total + 1):
            expect(self.counter).to_have_text(f"Întrebarea {number} din {total}")
            self.answer_current(correctly=number <= correct_count)
            self.next()
        expect(self.page.get_by_text("Scorul tău")).to_be_visible()
