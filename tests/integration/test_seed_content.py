"""Importul de conținut (#47, #150): baza conține exact ce e în content/level-*.json."""

import os
import shutil
import subprocess

import pytest

from support import content
from support.env import ROOT
from support.supabase_api import SupabaseApi


def test_cele_4_niveluri_in_ordine(api: SupabaseApi):
    levels = api.admin_rows("levels", "select=title,position&order=position")
    assert levels == [{"title": data["title"], "position": data["position"]} for data in content.all_levels()]


@pytest.mark.parametrize("position", [1, 2, 3, 4])
def test_lectiile_si_intrebarile_nivelului(api: SupabaseApi, position: int):
    data = content.level(position)
    level_id = api.admin_rows("levels", f"select=id&position=eq.{position}")[0]["id"]

    lessons = api.admin_rows("lessons", f"select=title,video_url,duration_sec&level_id=eq.{level_id}&order=position")
    assert lessons == [
        {"title": lesson["title"], "video_url": lesson["video_url"], "duration_sec": lesson["duration_sec"]}
        for lesson in data["lessons"]
    ]

    questions = api.admin_rows(
        "questions", f"select=external_id,question_text,options,correct_answers&level_id=eq.{level_id}"
    )
    by_id = {row["external_id"]: row for row in questions}
    assert set(by_id) == {question["id"] for question in data["questions"]}
    for question in data["questions"]:
        row = by_id[question["id"]]
        assert row["question_text"] == question["text"]
        assert row["options"] == question["options"]
        assert row["correct_answers"] == question["correct"], question["id"]


def node_major() -> int:
    node = shutil.which("node")
    if node is None:
        return 0
    return int(subprocess.run([node, "--version"], capture_output=True, text=True).stdout.lstrip("v").split(".")[0])


# Importul încarcă direct fișiere .ts, deci cere Node 24 (cum cere și proiectul). run_all.sh îl pune în PATH.
@pytest.mark.skipif(node_major() < 24, reason="importul cere Node 24 în PATH (rulează prin npm run test:all)")
def test_importul_repetat_nu_creeaza_duplicate(api: SupabaseApi):
    before = {table: len(api.admin_rows(table, "select=id")) for table in ("levels", "lessons", "questions")}
    result = subprocess.run(
        ["npm", "run", "--silent", "db:test:seed"], cwd=ROOT, capture_output=True, text=True, env=os.environ
    )
    assert result.returncode == 0, result.stderr
    after = {table: len(api.admin_rows(table, "select=id")) for table in ("levels", "lessons", "questions")}
    assert after == before
