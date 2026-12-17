"""Bara de sus (SiteHeader): meniul principal și butonul Deconectare."""

from playwright.sync_api import Locator, Page


class SiteHeader:
    def __init__(self, page: Page):
        self.page = page

    @property
    def logout_button(self) -> Locator:
        return self.page.get_by_role("button", name="Deconectare")

    @property
    def navigation(self) -> Locator:
        # Pe desktop meniul e sus, pe telefon jos; e vizibil doar unul dintre ele.
        return self.page.get_by_role("navigation", name="Navigare principală")

    def nav_link(self, label: str) -> Locator:
        return self.navigation.get_by_role("link", name=label, exact=True)

    def logout(self) -> None:
        self.logout_button.click()
        self.page.wait_for_url("**/start")
