"""Conținutul din content/level-*.json, aceeași sursă din care se face importul în bază."""

import json
from functools import cache

from support.env import ROOT


@cache
def level(position: int) -> dict:
    return json.loads((ROOT / "content" / f"level-{position}.json").read_text(encoding="utf-8"))


def all_levels() -> list[dict]:
    return [level(position) for position in range(1, 5)]


def correct_options(question_text: str) -> list[str]:
    """Textele variantelor corecte pentru o întrebare, găsită după text."""
    for data in all_levels():
        for question in data["questions"]:
            if question["text"] == question_text:
                return [question["options"][i] for i in question["correct"]]
    raise KeyError(f"Întrebarea nu e în conținut: {question_text}")


def question(question_text: str) -> dict:
    """Întrebarea din conținut (cu răspunsul corect și explicația), găsită după text."""
    for data in all_levels():
        for item in data["questions"]:
            if item["text"] == question_text:
                return item
    raise KeyError(f"Întrebarea nu e în conținut: {question_text}")


def wrong_options(question_text: str) -> list[str]:
    """Un răspuns sigur greșit: prima variantă care nu e corectă, bifată singură."""
    item = question(question_text)
    wrong = [option for i, option in enumerate(item["options"]) if i not in item["correct"]]
    return wrong[:1]
