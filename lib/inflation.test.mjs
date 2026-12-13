import assert from "node:assert/strict";
import { test } from "node:test";
import {
  exceedsMaximum,
  inflationResult,
  purchasingPower,
  validateInflation,
} from "./inflation.ts";

const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 0.01, `${actual}`);

test("formula din tichet: 1.000 lei, 10% pe an, 2 ani", () => {
  // 1.000 / (1 + 0,1)^2 = 1.000 / 1,21 = 826,45
  close(purchasingPower(1000, 0.1, 2), 826.45);
});

test("cât s-a pierdut, în lei și în procente", () => {
  const result = inflationResult(1000, 0.1, 2);
  close(result.purchasingPower, 826.45);
  close(result.lostLei, 173.55);
  close(result.lostPercent, 17.355);
});

test("fără inflație nu se pierde nimic", () => {
  const result = inflationResult(500, 0, 10);
  assert.equal(result.purchasingPower, 500);
  assert.equal(result.lostLei, 0);
  assert.equal(result.lostPercent, 0);
});

test("validare: date corecte, cu virgulă la zecimale", () => {
  const { errors, input } = validateInflation({ amount: "250,50", years: "5", rate: "4,5" });
  assert.deepEqual(errors, {});
  assert.deepEqual(input, { amount: 250.5, years: 5, annualRate: 0.045 });
});

test("validare: câmpuri goale", () => {
  const { errors, input } = validateInflation({ amount: "", years: "", rate: "" });
  assert.equal(input, null);
  assert.equal(errors.amount, "Scrie suma.");
  assert.equal(errors.years, "Scrie numărul de ani.");
  assert.equal(errors.rate, "Scrie rata medie a inflației.");
});

test("validare: limitele sumei, anilor și inflației", () => {
  assert.deepEqual(validateInflation({ amount: "1", years: "1", rate: "0" }).errors, {});
  assert.deepEqual(validateInflation({ amount: "100000", years: "100", rate: "100" }).errors, {});
  const low = validateInflation({ amount: "0,99", years: "0", rate: "-1" });
  assert.equal(low.input, null);
  assert.equal(low.errors.amount, "Suma trebuie să fie între 1 și 100.000 lei.");
  assert.equal(low.errors.years, "Numărul de ani trebuie să fie între 1 și 100.");
  assert.equal(low.errors.rate, "Inflația trebuie să fie între 0 și 100%.");
  const high = validateInflation({ amount: "100000,01", years: "101", rate: "100,5" });
  assert.equal(high.errors.amount, "Suma trebuie să fie între 1 și 100.000 lei.");
  assert.equal(high.errors.years, "Numărul de ani trebuie să fie între 1 și 100.");
  assert.equal(high.errors.rate, "Inflația trebuie să fie între 0 și 100%.");
});

test("validare: text, ani cu zecimale și sume cu peste 2 zecimale", () => {
  const { errors } = validateInflation({ amount: "1.000", years: "5,5", rate: "abc" });
  assert.equal(errors.amount, "Scrie o sumă validă, de exemplu 1000 sau 250,50.");
  assert.equal(errors.years, "Numărul de ani trebuie să fie un număr întreg.");
  assert.equal(errors.rate, "Scrie un procent valid, de exemplu 5 sau 4,5.");
});

test("validare: un număr foarte lung (Infinity) e respins, nu ajunge în calcul", () => {
  const huge = "9".repeat(400);
  assert.equal(Number(huge), Infinity);
  const { errors, input } = validateInflation({ amount: huge, years: huge, rate: huge });
  assert.equal(input, null);
  assert.equal(errors.amount, "Scrie o sumă validă, de exemplu 1000 sau 250,50.");
  assert.equal(errors.years, "Numărul de ani trebuie să fie un număr întreg.");
  assert.equal(errors.rate, "Scrie un procent valid, de exemplu 5 sau 4,5.");
});

test("la limitele maxime rezultatul e un număr finit", () => {
  const result = inflationResult(100000, 1, 100);
  assert.ok(Number.isFinite(result.purchasingPower));
  assert.ok(result.purchasingPower >= 0);
  assert.ok(Number.isFinite(result.lostPercent));
});

test("scrierea se oprește doar peste maxim, nu sub minim", () => {
  assert.equal(exceedsMaximum("amount", "100000"), false);
  assert.equal(exceedsMaximum("amount", "100000,5"), true);
  assert.equal(exceedsMaximum("years", "100"), false);
  assert.equal(exceedsMaximum("years", "101"), true);
  assert.equal(exceedsMaximum("rate", "100"), false);
  assert.equal(exceedsMaximum("rate", "101"), true);
  for (const [field, text] of [
    ["years", "1"],
    ["amount", "0"],
    ["rate", "4,"],
    ["amount", ""],
    ["amount", "abc"],
  ]) {
    assert.equal(exceedsMaximum(field, text), false, `${field}: ${text}`);
  }
});
