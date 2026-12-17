"""Lecțiile video (#5: TC-05-01, 03, 04; TC-07-01)."""

import re

import httpx
import pytest
from playwright.sync_api import Page, expect

from e2e.pages.lessons_page import LessonsPage
from e2e.pages.level_page import LevelPage
from support import content
from support.supabase_api import QaUser, SupabaseApi

LESSONS = content.level(1)["lessons"]


@pytest.mark.mobile
def test_lectiile_vin_din_baza_cu_player_youtube_nocookie(logged_in_page: Page):
    lessons = LessonsPage(logged_in_page, 1).open()
    for lesson in LESSONS:
        expect(lessons.lesson(lesson["title"])).to_be_visible()
        expect(lessons.player(lesson["title"])).to_have_attribute(
            "src", re.compile(r"^https://www\.youtube-nocookie\.com/embed/[\w-]{11}")
        )
    # Butonul de final apare doar după ce toate lecțiile sunt vizionate.
    expect(lessons.continue_link).to_have_count(0)
    lessons.assert_no_horizontal_scroll()


def test_lectia_vizionata_ramane_marcata_dupa_reincarcare(
    logged_in_page: Page, api: SupabaseApi, new_user: QaUser
):
    lessons = LessonsPage(logged_in_page, 1).open()
    first = LESSONS[0]["title"]
    lessons.mark_watched(first)
    logged_in_page.reload()
    expect(lessons.watched_mark(first)).to_be_visible()
    expect(lessons.done_button(first)).to_have_count(0)
    # Progresul e salvat în user_progress, pentru contul logat (TC-07-01).
    rows = api.admin_rows("user_progress", f"select=lesson_id&user_id=eq.{new_user.id}")
    assert len(rows) == 1


def test_dupa_ultima_lectie_apare_continua_la_exersare(logged_in_page: Page):
    lessons = LessonsPage(logged_in_page, 1).open()
    for lesson in LESSONS:
        lessons.mark_watched(lesson["title"])
    expect(lessons.continue_link).to_be_visible()
    lessons.continue_link.click()
    logged_in_page.wait_for_url("**/nivel/1/exersare")
    level = LevelPage(logged_in_page, 1).open()
    expect(level.step_done("lessons")).to_be_visible()
    expect(level.steps_done).to_have_text("1 din 3 pași terminați")


@pytest.mark.network
@pytest.mark.parametrize(
    "lesson",
    [lesson for data in content.all_levels() for lesson in data["lessons"]],
    ids=lambda lesson: lesson["video_url"].rsplit("/", 1)[-1],
)
def test_clipurile_din_continut_exista_pe_youtube(lesson: dict):
    """TC-05-02/07, partea automatizabilă: clipul există și poate fi inclus în pagină."""
    video_id = lesson["video_url"].rstrip("/").rsplit("/", 1)[-1]
    try:
        response = httpx.get(
            "https://www.youtube.com/oembed",
            params={"url": f"https://www.youtube.com/watch?v={video_id}", "format": "json"},
            timeout=15,
        )
    except httpx.HTTPError as error:
        pytest.skip(f"YouTube nu răspunde: {error}")
    assert response.status_code == 200, f"Clipul {video_id} ({lesson['title']}) nu e disponibil"
