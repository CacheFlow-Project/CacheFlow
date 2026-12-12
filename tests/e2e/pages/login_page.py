"""Logarea (/login)."""

from playwright.sync_api import Locator

from e2e.pages.home_page import HOME_URL

from e2e.pages.base_page import BasePage


class LoginPage(BasePage):
    path = "/login"

    @property
    def form_error(self) -> Locator:
        # Next.js are și el un role="alert" gol (anunțul de rută), în afara conținutului.
        return self.page.get_by_role("main").get_by_role("alert")

    def fill(self, email: str, password: str) -> None:
        self.page.get_by_label("Email").fill(email)
        self.page.get_by_label("Parolă").fill(password)

    def submit(self) -> None:
        self.page.get_by_role("button", name="Intră în cont").click()

    def login(self, email: str, password: str) -> None:
        """Logare reușită: ajunge pe Acasă."""
        self.fill(email, password)
        self.submit()
        self.page.wait_for_url(HOME_URL)
