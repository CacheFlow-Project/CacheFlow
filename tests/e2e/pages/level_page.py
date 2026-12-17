"""Pagina unui nivel (/nivel/<id>): cei 3 pași și starea nivelului."""

import re

from playwright.sync_api import Locator, Page

from e2e.pages.base_page import BasePage

STEP_TITLES = {"lessons": "Lecții video", "practice": "Exersare", "tool": "Instrument"}


class LevelPage(BasePage):
    def __init__(self, page: Page, level_id: int):
        super().__init__(page)
        self.level_id = level_id
        self.path = f"/nivel/{level_id}"

    @property
    def steps_done(self) -> Locator:
        return self.page.get_by_text(re.compile(r"^\d+ din 3 pași terminați$"))

    @property
    def studied_banner(self) -> Locator:
        return self.page.get_by_role("status").filter(has_text="Nivel studiat!")

    @property
    def locked_message(self) -> Locator:
        return self.page.get_by_text(f"Nivelul {self.level_id} este blocat")

    def step(self, key: str) -> Locator:
        return self.page.get_by_role("link", name=re.compile(STEP_TITLES[key]))

    def step_done(self, key: str) -> Locator:
        # Un pas terminat are în nume textul ascuns „(gata)”, pentru cititoarele de ecran.
        return self.page.get_by_role("link", name=re.compile(rf"{STEP_TITLES[key]}.*\(gata\)"))
