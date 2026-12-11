// Teste unitare pentru logica bugetului lunar (#93, schema #68). Rulare: npm test
// Folosesc runner-ul inclus în Node (node:test), fără pachete în plus.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  isValidMonth,
  monthToFirstDay,
  firstDayToMonth,
  isValidGroup,
  summarizeAllocations,
  DEFAULT_BUDGET_CATEGORIES,
} from "./budget-month.ts";

test("luni valide în format AAAA-LL", () => {
  assert.equal(isValidMonth("2026-01"), true);
  assert.equal(isValidMonth("2026-12"), true);
  assert.equal(isValidMonth("1999-09"), true);
});

test("luni invalide", () => {
  assert.equal(isValidMonth("2026-00"), false);
  assert.equal(isValidMonth("2026-13"), false);
  assert.equal(isValidMonth("2026-1"), false);
  assert.equal(isValidMonth("26-01"), false);
  assert.equal(isValidMonth("2026/01"), false);
  assert.equal(isValidMonth(""), false);
});

test("conversie lună ↔ dată (prima zi a lunii)", () => {
  assert.equal(monthToFirstDay("2026-12"), "2026-12-01");
  assert.equal(firstDayToMonth("2026-12-01"), "2026-12");
  assert.equal(firstDayToMonth("2026-12-31"), "2026-12");
});

test("grupuri valide / invalide", () => {
  assert.equal(isValidGroup("nevoi"), true);
  assert.equal(isValidGroup("dorințe"), true);
  assert.equal(isValidGroup("economii"), true);
  assert.equal(isValidGroup("altceva"), false);
  assert.equal(isValidGroup(""), false);
});

test("categoriile implicite au nume și grup valid", () => {
  assert.equal(DEFAULT_BUDGET_CATEGORIES.length, 7);
  for (const category of DEFAULT_BUDGET_CATEGORIES) {
    assert.ok(category.name.length > 0);
    assert.equal(isValidGroup(category.group), true);
  }
  assert.equal(DEFAULT_BUDGET_CATEGORIES[4].name, "Economii");
  assert.equal(DEFAULT_BUDGET_CATEGORIES[4].group, "economii");
});

test("alocare sub venit: rămâne nealocat, fără avertisment", () => {
  const s = summarizeAllocations(1000, [300, 200, 100]);
  assert.equal(s.totalAllocated, 600);
  assert.equal(s.unallocated, 400);
  assert.equal(s.overAllocated, false);
});

test("alocare exact pe venit: nealocat 0, fără avertisment", () => {
  const s = summarizeAllocations(1000, [700, 300]);
  assert.equal(s.unallocated, 0);
  assert.equal(s.overAllocated, false);
});

test("supra-alocare: nealocat negativ și avertisment", () => {
  const s = summarizeAllocations(1000, [700, 400]);
  assert.equal(s.totalAllocated, 1100);
  assert.equal(s.unallocated, -100);
  assert.equal(s.overAllocated, true);
});

test("fără categorii: totul e nealocat", () => {
  const s = summarizeAllocations(1500, []);
  assert.equal(s.totalAllocated, 0);
  assert.equal(s.unallocated, 1500);
  assert.equal(s.overAllocated, false);
});
