"""Baza tuturor paginilor: deschidere, bara de sus, verificarea lățimii pe telefon."""

from playwright.sync_api import Locator, Page

from e2e.pages.components.site_header import SiteHeader


class BasePage:
    path = "/"

    def __init__(self, page: Page):
        self.page = page
        self.header = SiteHeader(page)

    def open(self):
        # Așteaptă și scripturile paginii (hidratarea React), ca prima tastare să nu se piardă.
        self.page.goto(self.path, wait_until="networkidle")
        return self

    def heading(self, name: str) -> Locator:
        return self.page.get_by_role("heading", name=name, exact=True)

    def horizontal_overflow(self) -> int:
        """Câți pixeli ies în dreapta ecranului (0 = fără derulare laterală)."""
        return self.page.evaluate(
            "() => document.documentElement.scrollWidth - document.documentElement.clientWidth"
        )

    def assert_no_horizontal_scroll(self) -> None:
        overflow = self.horizontal_overflow()
        width = self.page.viewport_size["width"] if self.page.viewport_size else "?"
        assert overflow <= 0, f"{self.path}: pagina iese cu {overflow}px din ecran la {width}px"
