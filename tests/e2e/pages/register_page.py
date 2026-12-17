"""Înregistrarea (/inregistrare)."""

from playwright.sync_api import Locator

from e2e.pages.base_page import BasePage
from e2e.pages.home_page import HOME_URL


class RegisterPage(BasePage):
    path = "/inregistrare"

    @property
    def form_error(self) -> Locator:
        # Next.js are și el un role="alert" gol (anunțul de rută), în afara conținutului.
        return self.page.get_by_role("main").get_by_role("alert")

    def fill(self, username: str, email: str, password: str, confirm: str | None = None) -> None:
        self.page.get_by_label("Nume de utilizator").fill(username)
        self.page.get_by_label("Email").fill(email)
        self.page.get_by_label("Parolă", exact=True).fill(password)
        self.page.get_by_label("Confirmă parola").fill(confirm if confirm is not None else password)

    def submit(self) -> None:
        self.page.get_by_role("button", name="Creează contul").click()

    def register(self, username: str, email: str, password: str) -> None:
        """Înregistrare reușită: confirmarea pe email e oprită (#139), deci ajunge pe Acasă."""
        self.fill(username, email, password)
        self.submit()
        self.page.wait_for_url(HOME_URL)
