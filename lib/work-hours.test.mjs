import assert from "node:assert/strict";
import { test } from "node:test";
import { exceedsMaximum, validateWorkHours, workHours } from "./work-hours.ts";

const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 0.01, `${actual}`);

test("calcul: 4.200 lei net, 168 de ore, obiect de 500 lei", () => {
  // 4.200 / 168 = 25 lei pe oră; 500 / 25 = 20 de ore; 20 / 8 = 2,5 zile
  const result = workHours(500, 4200, 168);
  close(result.hours, 20);
  close(result.days, 2.5);
});

test("calcul: obiectul costă cât un salariu întreg", () => {
  const result = workHours(3000, 3000, 160);
  close(result.hours, 160);
  close(result.days, 20);
});

test("validare: date corecte, cu virgulă la zecimale", () => {
  const { errors, input } = validateWorkHours({
    price: "99,90",
    salary: "4200",
    monthlyHours: "168",
  });
  assert.deepEqual(errors, {});
  assert.deepEqual(input, { price: 99.9, salary: 4200, monthlyHours: 168 });
});

test("validare: câmpuri goale", () => {
  const { errors, input } = validateWorkHours({ price: "", salary: "", monthlyHours: "" });
  assert.equal(input, null);
  assert.equal(errors.price, "Scrie prețul.");
  assert.equal(errors.salary, "Scrie salariul net lunar.");
  assert.equal(errors.monthlyHours, "Scrie câte ore lucrezi pe lună.");
});

test("validare: 0 și valori negative sunt semnalate (criteriu din tichet)", () => {
  const { errors, input } = validateWorkHours({ price: "0", salary: "-100", monthlyHours: "0" });
  assert.equal(input, null);
  assert.equal(errors.price, "Suma trebuie să fie între 1 și 100.000 lei.");
  assert.equal(errors.salary, "Suma trebuie să fie între 1 și 100.000 lei.");
  assert.equal(errors.monthlyHours, "Orele trebuie să fie între 1 și 744.");
});

test("validare: limitele maxime", () => {
  assert.deepEqual(
    validateWorkHours({ price: "100000", salary: "100000", monthlyHours: "744" }).errors,
    {},
  );
  const { errors } = validateWorkHours({
    price: "100000,01",
    salary: "100001",
    monthlyHours: "745",
  });
  assert.equal(errors.price, "Suma trebuie să fie între 1 și 100.000 lei.");
  assert.equal(errors.salary, "Suma trebuie să fie între 1 și 100.000 lei.");
  assert.equal(errors.monthlyHours, "Orele trebuie să fie între 1 și 744.");
});

test("validare: text, ore cu zecimale și sume cu peste 2 zecimale", () => {
  const { errors } = validateWorkHours({ price: "1.000", salary: "abc", monthlyHours: "160,5" });
  assert.equal(errors.price, "Scrie o sumă validă, de exemplu 250 sau 99,90.");
  assert.equal(errors.salary, "Scrie o sumă validă, de exemplu 250 sau 99,90.");
  assert.equal(errors.monthlyHours, "Orele trebuie să fie un număr întreg.");
});

test("validare: un număr foarte lung (Infinity) e respins, nu ajunge în calcul", () => {
  const huge = "9".repeat(400);
  const { errors, input } = validateWorkHours({ price: huge, salary: huge, monthlyHours: huge });
  assert.equal(input, null);
  assert.equal(errors.price, "Scrie o sumă validă, de exemplu 250 sau 99,90.");
  assert.equal(errors.monthlyHours, "Orele trebuie să fie un număr întreg.");
});

test("la limite rezultatul e un număr finit", () => {
  const most = workHours(100000, 1, 744);
  assert.ok(Number.isFinite(most.hours) && Number.isFinite(most.days));
  const least = workHours(1, 100000, 1);
  assert.ok(Number.isFinite(least.hours) && least.hours > 0);
});

test("scrierea se oprește doar peste maxim, nu sub minim", () => {
  assert.equal(exceedsMaximum("price", "100000"), false);
  assert.equal(exceedsMaximum("price", "100000,5"), true);
  assert.equal(exceedsMaximum("salary", "100001"), true);
  assert.equal(exceedsMaximum("monthlyHours", "744"), false);
  assert.equal(exceedsMaximum("monthlyHours", "745"), true);
  for (const [field, text] of [
    ["monthlyHours", "1"],
    ["price", "0"],
    ["salary", "4,"],
    ["price", ""],
    ["price", "abc"],
  ]) {
    assert.equal(exceedsMaximum(field, text), false, `${field}: ${text}`);
  }
});
