"""O întrebare cu variante de bifat (QuestionCard), folosită la exersare și la teste."""

import re

from playwright.sync_api import Locator, Page, expect

from support import content


class QuestionCard:
    def __init__(self, page: Page):
        self.page = page

    @property
    def question_text(self) -> str:
        return self.page.locator("fieldset legend").inner_text().strip()

    def option(self, text: str) -> Locator:
        # După trimitere, eticheta primește și „✓ Corect” sau „✗ Greșit”.
        name = re.compile(rf"^{re.escape(text)}( [✓✗] (Corect|Greșit))?$")
        return self.page.get_by_role("checkbox", name=name)

    @property
    def submit_button(self) -> Locator:
        return self.page.get_by_role("button", name="Trimite")

    @property
    def next_button(self) -> Locator:
        return self.page.get_by_role("button", name="Următoarea")

    @property
    def feedback(self) -> Locator:
        return self.page.get_by_role("status").filter(has_text=re.compile("Corect!|Greșit!"))

    def choose(self, options: list[str]) -> None:
        for text in options:
            self.option(text).check()

    def submit(self) -> None:
        self.submit_button.click()

    def answer(self, correctly: bool) -> str:
        """Bifează răspunsul corect sau unul greșit, după conținut, și trimite. Întoarce întrebarea."""
        text = self.question_text
        options = content.correct_options(text) if correctly else content.wrong_options(text)
        self.choose(options)
        self.submit()
        expect(self.feedback).to_contain_text("Corect!" if correctly else "Greșit!")
        return text
