// Teste unitare pentru statisticile de profil (#97). Rulare: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { correctRate, levelPercent } from "./profile-stats.ts";

const progress = (overrides = {}) => ({
  lessonsWatched: 0,
  lessonsTotal: 4,
  practiceDone: false,
  toolDone: false,
  testPassed: false,
  ...overrides,
});

test("nivel neînceput: 0%, nivel complet: 100%", () => {
  assert.equal(levelPercent(progress()), 0);
  assert.equal(
    levelPercent(
      progress({ lessonsWatched: 4, practiceDone: true, toolDone: true, testPassed: true }),
    ),
    100,
  );
});

test("fiecare pas valorează 25%", () => {
  assert.equal(levelPercent(progress({ lessonsWatched: 4 })), 25);
  assert.equal(levelPercent(progress({ practiceDone: true })), 25);
  assert.equal(levelPercent(progress({ toolDone: true })), 25);
  assert.equal(levelPercent(progress({ testPassed: true })), 25);
});

test("nivel studiat, cu testul netrecut: 75%", () => {
  assert.equal(
    levelPercent(progress({ lessonsWatched: 4, practiceDone: true, toolDone: true })),
    75,
  );
});

test("lecțiile cresc procentul proporțional, rotunjit", () => {
  assert.equal(levelPercent(progress({ lessonsWatched: 1, lessonsTotal: 5 })), 5);
  assert.equal(levelPercent(progress({ lessonsWatched: 2 })), 13);
  assert.equal(levelPercent(progress({ lessonsWatched: 2, practiceDone: true })), 38);
});

test("nivel fără lecții: partea de lecții rămâne 0", () => {
  assert.equal(levelPercent(progress({ lessonsTotal: 0, practiceDone: true })), 25);
});

test("rata de răspunsuri corecte; fără răspunsuri e null, nu 0", () => {
  assert.equal(correctRate(0, 0), null);
  assert.equal(correctRate(0, 5), 0);
  assert.equal(correctRate(2, 3), 67);
  assert.equal(correctRate(10, 10), 100);
});
