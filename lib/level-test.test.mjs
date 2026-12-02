// Teste unitare pentru selecția întrebărilor testului de nivel (#86). Rulare: npm test
// Folosesc runner-ul inclus în Node (node:test), fără pachete în plus.
// Shuffle-ul e înlocuit cu identitatea, ca rezultatul să fie determinist.
import { test } from "node:test";
import assert from "node:assert/strict";
import { selectTestItems, LEVEL_TEST_QUESTION_COUNT } from "./level-test.ts";

const identity = (items) => [...items];
const q = (id) => ({ id });
const pool = (n) => Array.from({ length: n }, (_, i) => q(i + 1));
const ids = (items) => items.map((item) => item.id);

test("testul de nivel are 10 întrebări", () => {
  assert.equal(LEVEL_TEST_QUESTION_COUNT, 10);
});

test("alege exact `count` întrebări dintr-o bancă mai mare", () => {
  const selected = selectTestItems(pool(20), [], 10, identity);
  assert.equal(selected.length, 10);
});

test("preferă întrebările noi față de cele din încercarea anterioară", () => {
  // Bancă 1..12; anterioare 1..5. Cu identity shuffle, primele 10 sunt noile (6..12) apoi 1..3.
  const selected = selectTestItems(pool(12), [1, 2, 3, 4, 5], 10, identity);
  assert.deepEqual(ids(selected), [6, 7, 8, 9, 10, 11, 12, 1, 2, 3]);
});

test("după un eșec, dacă sunt destule întrebări noi, nu repetă niciuna", () => {
  // Bancă 1..20; anterioare 1..10. Toate cele 10 selectate sunt din 11..20 (noi).
  const selected = selectTestItems(
    pool(20),
    Array.from({ length: 10 }, (_, i) => i + 1),
    10,
    identity,
  );
  const repeated = ids(selected).filter((id) => id <= 10);
  assert.deepEqual(repeated, []);
  assert.equal(selected.length, 10);
});

test("completează cu întrebări vechi când nu sunt destule noi", () => {
  // Bancă 1..10, toate folosite anterior → trebuie să întoarcă 10 (le refolosește).
  const selected = selectTestItems(
    pool(10),
    Array.from({ length: 10 }, (_, i) => i + 1),
    10,
    identity,
  );
  assert.equal(selected.length, 10);
});

test("nu întoarce duplicate", () => {
  const selected = selectTestItems(pool(12), [1, 2, 3], 10, identity);
  assert.equal(new Set(ids(selected)).size, selected.length);
});

test("dacă banca e mai mică decât `count`, întoarce tot ce există", () => {
  const selected = selectTestItems(pool(4), [], 10, identity);
  assert.equal(selected.length, 4);
});
