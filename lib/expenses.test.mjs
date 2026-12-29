// Teste unitare pentru cheltuielile lunii (#95). Rulare: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { isDateInMonth, isPositiveAmount, previousMonth } from "./expenses.ts";

test("luna anterioară, inclusiv trecerea peste an", () => {
  assert.equal(previousMonth("2026-12"), "2026-11");
  assert.equal(previousMonth("2026-10"), "2026-09");
  assert.equal(previousMonth("2027-01"), "2026-12");
});

test("prima și ultima zi fac parte din lună", () => {
  assert.equal(isDateInMonth("2026-12-01", "2026-12"), true);
  assert.equal(isDateInMonth("2026-12-31", "2026-12"), true);
});

test("o dată din altă lună sau din alt an e respinsă", () => {
  assert.equal(isDateInMonth("2026-11-30", "2026-12"), false);
  assert.equal(isDateInMonth("2025-12-10", "2026-12"), false);
});

test("zilele inexistente și formatele greșite sunt respinse", () => {
  assert.equal(isDateInMonth("2026-02-30", "2026-02"), false);
  assert.equal(isDateInMonth("2026-12-32", "2026-12"), false);
  assert.equal(isDateInMonth("2026-12-1", "2026-12"), false);
  assert.equal(isDateInMonth("", "2026-12"), false);
});

test("29 februarie e valid doar în an bisect", () => {
  assert.equal(isDateInMonth("2028-02-29", "2028-02"), true);
  assert.equal(isDateInMonth("2027-02-29", "2027-02"), false);
});

test("suma trebuie să fie mai mare ca zero, și după rotunjirea la bani", () => {
  assert.equal(isPositiveAmount(0.01), true);
  for (const amount of [0, -5, 0.004, NaN, Infinity]) {
    assert.equal(isPositiveAmount(amount), false);
  }
});
