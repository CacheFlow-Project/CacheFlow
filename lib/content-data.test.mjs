// Verifică fișierele reale de conținut (content/level-*.json), ca o greșeală să nu ajungă
// în aplicație prin import (#21–#24, #29, #47). Rulare: npm test
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { validateLevel } from "./content.ts";
import { LEVEL_TEST_QUESTION_COUNT } from "./level-test.ts";
import { getEmbedUrl } from "./video.ts";

const CONTENT_DIR = new URL("../content/", import.meta.url);
const files = readdirSync(CONTENT_DIR).filter((name) => /^level-\d+\.json$/.test(name));
const levels = files.map((name) => ({
  name,
  data: JSON.parse(readFileSync(new URL(name, CONTENT_DIR), "utf8")),
}));

test("există fișierele pentru cele 4 niveluri, cu pozițiile 1–4", () => {
  assert.deepEqual(levels.map(({ data }) => data.position).sort(), [1, 2, 3, 4]);
});

for (const { name, data } of levels) {
  test(`${name}: respectă formatul de conținut`, () => {
    assert.deepEqual(validateLevel(data), []);
  });

  test(`${name}: are destule întrebări pentru testul de nivel`, () => {
    assert.ok(data.questions.length >= LEVEL_TEST_QUESTION_COUNT, `${data.questions.length}`);
  });

  test(`${name}: fiecare lecție are un clip YouTube care se poate încorpora`, () => {
    assert.ok(data.lessons.length > 0, "nivelul nu are lecții");
    for (const lesson of data.lessons) {
      assert.notEqual(getEmbedUrl(lesson.video_url), null, `${lesson.title}: ${lesson.video_url}`);
    }
  });

  test(`${name}: fiecare lecție are durata completată`, () => {
    for (const lesson of data.lessons) {
      assert.ok(lesson.duration_sec > 0, `${lesson.title}: duration_sec = ${lesson.duration_sec}`);
    }
  });
}

test("id-urile întrebărilor sunt unice în toate nivelurile", () => {
  const ids = levels.flatMap(({ data }) => data.questions.map((question) => question.id));
  assert.equal(new Set(ids).size, ids.length);
});
