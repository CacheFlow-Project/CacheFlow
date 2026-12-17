// Teste unitare pentru evaluarea răspunsurilor (#49). Rulare: npm test
// Folosesc runner-ul inclus în Node (node:test), fără pachete în plus.
import { test } from "node:test";
import assert from "node:assert/strict";
import { isExactMatch } from "./questions.ts";

test("un singur răspuns corect, bifat corect", () => {
  assert.equal(isExactMatch([0], [0]), true);
});

test("mai multe răspunsuri corecte, toate bifate (ordinea nu contează)", () => {
  assert.equal(isExactMatch([0, 2], [0, 2]), true);
  assert.equal(isExactMatch([2, 0], [0, 2]), true);
});

test("o variantă bifată în plus face răspunsul greșit", () => {
  assert.equal(isExactMatch([0, 1], [0]), false);
  assert.equal(isExactMatch([0, 1, 2], [0, 2]), false);
});

test("o variantă corectă nebifată face răspunsul greșit", () => {
  assert.equal(isExactMatch([0], [0, 2]), false);
});

test("nicio variantă bifată e răspuns greșit", () => {
  assert.equal(isExactMatch([], [0]), false);
  assert.equal(isExactMatch([], [0, 2]), false);
});

test("o variantă greșită în locul celei corecte", () => {
  assert.equal(isExactMatch([1], [0]), false);
  assert.equal(isExactMatch([0, 1], [0, 2]), false);
});

// Cazurile de test din #10: corectele sunt A și C (pozițiile 0 și 2).
const A_C = [0, 2];

test("A și C bifate: corect (TC-10-02)", () => {
  assert.equal(isExactMatch([0, 2], A_C), true);
});

test("doar A bifată: greșit, setul e incomplet (TC-10-03)", () => {
  assert.equal(isExactMatch([0], A_C), false);
});

test("A, C și D bifate: greșit, are o variantă în plus (TC-10-04)", () => {
  assert.equal(isExactMatch([0, 2, 3], A_C), false);
});

test("B și D bifate: greșit (TC-10-05)", () => {
  assert.equal(isExactMatch([1, 3], A_C), false);
});

test("toate variantele bifate: greșit (TC-10-06)", () => {
  assert.equal(isExactMatch([0, 1, 2, 3], A_C), false);
});

test("C bifată înaintea lui A: corect, ordinea nu contează (TC-10-07)", () => {
  assert.equal(isExactMatch([2, 0], A_C), true);
});
