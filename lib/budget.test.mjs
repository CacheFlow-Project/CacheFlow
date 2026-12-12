import assert from "node:assert/strict";
import { test } from "node:test";
import { calculateBalance, exceedsMaxAmount } from "./budget.ts";
import { BUDGET_MAX_AMOUNT_LEI } from "./config.ts";

test("limita simulatorului de buget este 100.000 lei (decizie PO, #148)", () => {
  assert.equal(BUDGET_MAX_AMOUNT_LEI, 100000);
});

test("sumele până la limită inclusiv sunt acceptate", () => {
  assert.equal(exceedsMaxAmount("", BUDGET_MAX_AMOUNT_LEI), false);
  assert.equal(exceedsMaxAmount("2500,50", BUDGET_MAX_AMOUNT_LEI), false);
  assert.equal(exceedsMaxAmount("100000", BUDGET_MAX_AMOUNT_LEI), false);
  assert.equal(exceedsMaxAmount("100000,00", BUDGET_MAX_AMOUNT_LEI), false);
});

test("sumele peste limită sunt respinse", () => {
  assert.equal(exceedsMaxAmount("100000,01", BUDGET_MAX_AMOUNT_LEI), true);
  assert.equal(exceedsMaxAmount("100001", BUDGET_MAX_AMOUNT_LEI), true);
  assert.equal(exceedsMaxAmount("999999999999999", BUDGET_MAX_AMOUNT_LEI), true);
});

test("soldul e exact la sumele maxime, calculat în bani", () => {
  const max = BUDGET_MAX_AMOUNT_LEI * 100;
  const balance = calculateBalance({
    income: max,
    rent: max,
    utilities: max,
    food: max,
    transport: max,
    other: 1,
  });
  // 100.000 lei − 4 × 100.000 lei − 0,01 lei = −300.000,01 lei
  assert.equal(balance, -30000001);
});

// Cazurile de test din #15 (TC-15-02…06), cu sumele în bani, cum calculează simulatorul.
const CHELTUIELI = { rent: 200000, utilities: 40000, food: 80000, transport: 30000, other: 20000 };

test("venit 5000 și cheltuieli 3700: rămân 1300 lei (TC-15-02)", () => {
  assert.equal(calculateBalance({ income: 500000, ...CHELTUIELI }), 130000);
});

test("venit egal cu cheltuielile: soldul e 0 (TC-15-03)", () => {
  assert.equal(calculateBalance({ income: 370000, ...CHELTUIELI }), 0);
});

test("venit 3000 și cheltuieli 3700: soldul e −700 lei (TC-15-04)", () => {
  assert.equal(calculateBalance({ income: 300000, ...CHELTUIELI }), -70000);
});

test("fără nicio sumă completată, soldul e 0, nu NaN (TC-15-06)", () => {
  const empty = { income: 0, rent: 0, utilities: 0, food: 0, transport: 0, other: 0 };
  assert.equal(calculateBalance(empty), 0);
});
