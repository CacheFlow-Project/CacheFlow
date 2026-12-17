// Teste unitare pentru logica bugetului lunar (#93, schema #171). Rulare: npm test
// Folosesc runner-ul inclus în Node (node:test), fără pachete în plus.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  isValidMonth,
  monthToFirstDay,
  firstDayToMonth,
  isValidGroup,
  summarizeAllocations,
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

test("grupuri valide sunt fără diacritice (ca în schema #171)", () => {
  assert.equal(isValidGroup("nevoi"), true);
  assert.equal(isValidGroup("dorinte"), true);
  assert.equal(isValidGroup("economii"), true);
  // Valoarea cu diacritic e doar etichetă de UI, nu valoare stocată.
  assert.equal(isValidGroup("dorințe"), false);
  assert.equal(isValidGroup("altceva"), false);
  assert.equal(isValidGroup(""), false);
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

test("zecimale: nu produce avertisment fals (calcul în bani)", () => {
  // 1000,10 + 0,20 = 1000,30 exact; cu float ar depăși 1000,30 și ar da fals pozitiv.
  const s = summarizeAllocations(1000.3, [1000.1, 0.2]);
  assert.equal(s.unallocated, 0);
  assert.equal(s.overAllocated, false);
  // Trei treimi care adună exact venitul.
  const t = summarizeAllocations(1000, [333.33, 333.33, 333.34]);
  assert.equal(t.unallocated, 0);
  assert.equal(t.overAllocated, false);
});

test("fără categorii: totul e nealocat", () => {
  const s = summarizeAllocations(1500, []);
  assert.equal(s.totalAllocated, 0);
  assert.equal(s.unallocated, 1500);
  assert.equal(s.overAllocated, false);
});
