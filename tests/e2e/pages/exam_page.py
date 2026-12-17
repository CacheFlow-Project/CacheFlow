"""Examenul (/examen): testele de nivel (#87) și examenul final (#91)."""

from playwright.sync_api import Page

from e2e.pages.base_page import BasePage


class ExamPage(BasePage):
    path = "/examen"

    @property
    def title(self):
        return self.heading("Examen")


class LevelTestPage(BasePage):
    """Testul unui nivel. Ecranul vine în #87; până atunci adresa răspunde 404."""

    def __init__(self, page: Page, level_id: int):
        super().__init__(page)
        self.level_id = level_id
        self.path = f"/examen/test/{level_id}"

    def exists(self) -> bool:
        """Ecranul există: răspunde fără 404, rămâne la aceeași adresă și nu e pagina „Pagina nu există”."""
        response = self.page.goto(self.path, wait_until="networkidle")
        if response is None or response.status == 404 or not self.page.url.endswith(self.path):
            return False
        return self.page.get_by_role("heading", name="Pagina nu există").count() == 0
