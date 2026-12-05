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
