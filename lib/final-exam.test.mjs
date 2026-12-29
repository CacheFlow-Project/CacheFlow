// Teste unitare pentru regulile examenului final (#90). Rulare: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { examDeadline, examStopReason, selectExamItems, summarizeByLevel } from "./final-exam.ts";
import { selectTestItems } from "./level-test.ts";

const pick = (items, count) => selectTestItems(items, [], count);

const startedAt = "2026-12-01T10:00:00.000Z";
const state = (time, answered = 0, mistakes = 0) => ({
  startedAt,
  now: new Date(`2026-12-01T${time}Z`),
  answered,
  mistakes,
});

test("termenul limită e la 25 de minute de la start", () => {
  assert.equal(examDeadline(startedAt).toISOString(), "2026-12-01T10:25:00.000Z");
});

test("timpul expiră exact la termen, nu înainte", () => {
  assert.equal(examStopReason(state("10:24:59.999")), null);
  assert.equal(examStopReason(state("10:25:00.000")), "timeout");
});

test("a 3-a greșeală oprește examenul, a 2-a nu", () => {
  assert.equal(examStopReason(state("10:05:00", 10, 2)), null);
  assert.equal(examStopReason(state("10:05:00", 10, 3)), "max_mistakes");
});

test("după termen, cu 3 greșeli, motivul rămâne limita de greșeli", () => {
  assert.equal(examStopReason(state("10:30:00", 10, 3)), "max_mistakes");
});

test("dacă toate cele 20 au răspuns, examenul nu mai expiră", () => {
  assert.equal(examStopReason(state("10:30:00", 20, 2)), null);
  assert.equal(examStopReason(state("10:30:00", 19, 0)), "timeout");
});

const pool = (perLevel) =>
  [1, 2, 3, 4].flatMap((level) =>
    Array.from({ length: perLevel }, (_, i) => ({ id: level * 100 + i, level_id: level })),
  );

test("examenul are 20 de întrebări diferite, câte 5 din fiecare nivel", () => {
  const items = selectExamItems(pool(12), [1, 2, 3, 4], pick);
  assert.equal(new Set(items.map((item) => item.id)).size, 20);
  for (const level of [1, 2, 3, 4]) {
    assert.equal(items.filter((item) => item.level_id === level).length, 5);
  }
});

test("eroare dacă un nivel nu are destule întrebări", () => {
  assert.throws(() => selectExamItems(pool(4), [1, 2, 3, 4], pick), /suficiente/);
});

test("rezumatul pe niveluri numără răspunsurile corecte", () => {
  const review = [
    { levelId: 2, isCorrect: true },
    { levelId: 1, isCorrect: false },
    { levelId: 2, isCorrect: false },
  ];
  assert.deepEqual(
    summarizeByLevel(
      [
        { id: 1, title: "Nivelul 1" },
        { id: 2, title: "Nivelul 2" },
        { id: 3, title: "Nivelul 3" },
      ],
      review,
    ),
    [
      { levelId: 1, levelName: "Nivelul 1", score: 0, total: 1 },
      { levelId: 2, levelName: "Nivelul 2", score: 1, total: 2 },
    ],
  );
});
