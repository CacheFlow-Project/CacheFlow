"""Ecranul Acasă (/), după logare (#62)."""

import re

from playwright.sync_api import Locator

from e2e.pages.base_page import BasePage

# Adresa paginii Acasă, oricare ar fi serverul: http://gazda:port/
HOME_URL = re.compile(r"^https?://[^/]+/$")


class HomePage(BasePage):
    path = "/"

    @property
    def title(self) -> Locator:
        return self.heading("Bun venit")

    @property
    def studied_summary(self) -> Locator:
        return self.page.get_by_text(re.compile(r"^Ai studiat \d+ din \d+ niveluri\.$"))

    @property
    def continue_link(self) -> Locator:
        return self.page.get_by_role("link", name=re.compile(r"^Continuă:"))
