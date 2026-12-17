"""Lecțiile video ale unui nivel (/nivel/<id>/lectii, #5)."""

from playwright.sync_api import Locator, Page, expect

from e2e.pages.base_page import BasePage


class LessonsPage(BasePage):
    def __init__(self, page: Page, level_id: int):
        super().__init__(page)
        self.level_id = level_id
        self.path = f"/nivel/{level_id}/lectii"

    def lesson(self, title: str) -> Locator:
        return self.page.get_by_role("listitem").filter(
            has=self.page.get_by_role("heading", name=title, exact=True)
        )

    def player(self, title: str) -> Locator:
        return self.lesson(title).locator("iframe")

    def watched_mark(self, title: str) -> Locator:
        return self.lesson(title).get_by_text("Vizionată", exact=True)

    def done_button(self, title: str) -> Locator:
        return self.lesson(title).get_by_role("button", name="Am terminat lecția")

    @property
    def continue_link(self) -> Locator:
        return self.page.get_by_role("link", name="Continuă la exersare")

    def mark_watched(self, title: str) -> None:
        self.done_button(title).click()
        expect(self.watched_mark(title)).to_be_visible()
