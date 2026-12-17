"""Ecranul de început pentru vizitatori (/start)."""

from e2e.pages.base_page import BasePage


class StartPage(BasePage):
    path = "/start"

    @property
    def title(self):
        return self.heading("Bun venit în CacheFlow")

    def go_to_login(self) -> None:
        self.page.get_by_role("link", name="Am cont").click()
        self.page.wait_for_url("**/login")

    def go_to_register(self) -> None:
        self.page.get_by_role("link", name="Sunt nou").click()
        self.page.wait_for_url("**/inregistrare")
