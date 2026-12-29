// Teste unitare pentru „Întrebările mele greșite” (#88). Rulare: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { groupByLevel, visibleMistakeIds } from "./wrong-questions.ts";

const mistake = (questionId, attemptType, attemptFinished) => ({
  questionId,
  attemptType,
  attemptFinished,
});

test("greșelile de la exersare apar imediat, chiar dacă exersarea nu e încheiată", () => {
  assert.deepEqual(visibleMistakeIds([mistake(1, "practice", false)]), [1]);
});

test("greșelile din test și examen apar doar după încheiere", () => {
  const ids = visibleMistakeIds([
    mistake(1, "level_test", false),
    mistake(2, "level_test", true),
    mistake(3, "final_exam", false),
    mistake(4, "final_exam", true),
  ]);
  assert.deepEqual(ids, [2, 4]);
});

test("o întrebare apare o singură dată", () => {
  assert.deepEqual(
    visibleMistakeIds([mistake(7, "practice", true), mistake(7, "level_test", true)]),
    [7],
  );
});

test("grupare pe nivel, în ordinea nivelurilor, fără nivelurile goale", () => {
  const levels = [
    { id: 10, title: "Nivelul 1" },
    { id: 5, title: "Nivelul 2" },
    { id: 7, title: "Nivelul 3" },
  ];
  const groups = groupByLevel(levels, [
    { id: 1, levelId: 7 },
    { id: 2, levelId: 10 },
    { id: 3, levelId: 7 },
  ]);
  assert.deepEqual(
    groups.map((group) => [group.levelName, group.count, group.questions.map((q) => q.id)]),
    [
      ["Nivelul 1", 1, [2]],
      ["Nivelul 3", 2, [1, 3]],
    ],
  );
});

test("fără greșeli, lista e goală", () => {
  assert.deepEqual(groupByLevel([{ id: 1, title: "Nivelul 1" }], []), []);
});
