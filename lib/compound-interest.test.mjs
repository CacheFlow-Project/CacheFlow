import assert from "node:assert/strict";
import { test } from "node:test";
import {
  exceedsMaximum,
  futureValue,
  growthByAge,
  totalDeposited,
  validateCompound,
} from "./compound-interest.ts";

const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 0.01, `${actual}`);

test("formula din tichet: 100 lei lunar, 12% pe an, 12 luni", () => {
  // 100 · ((1 + 0,01)^12 − 1) / 0,01 = 1.268,25
  close(futureValue(100, 0.12, 12), 1268.25);
});

test("fără dobândă, valoarea e doar suma depusă", () => {
  assert.equal(futureValue(200, 0, 24), 4800);
});

test("zero luni înseamnă 0 lei", () => {
  assert.equal(futureValue(100, 0.05, 0), 0);
});

test("suma depusă din buzunar: 100 lei lunar, de la 30 la 65 de ani", () => {
  assert.equal(totalDeposited(100, 30, 65), 42000);
});

test("curbele: de la 18 ani strângi mai mult decât de la 30", () => {
  const points = growthByAge(100, 0.06, 65);
  assert.equal(points[0].age, 18);
  assert.equal(points.at(-1).age, 65);
  const last = points.at(-1);
  close(last.early, futureValue(100, 0.06, 47 * 12));
  close(last.late, futureValue(100, 0.06, 35 * 12));
  assert.ok(last.early > last.late);
});

test("curba de la 30 de ani e 0 înainte de 30", () => {
  const points = growthByAge(100, 0.06, 65);
  assert.equal(points.find((point) => point.age === 29).late, 0);
  assert.equal(points.find((point) => point.age === 30).late, 0);
  assert.ok(points.find((point) => point.age === 31).late > 0);
});

test("validare: date corecte, cu virgulă la zecimale", () => {
  const { errors, input } = validateCompound({ monthly: "150,50", rate: "4,5", endAge: "65" });
  assert.deepEqual(errors, {});
  assert.deepEqual(input, { monthly: 150.5, annualRate: 0.045, endAge: 65 });
});

test("validare: câmpuri goale", () => {
  const { errors, input } = validateCompound({ monthly: "", rate: "", endAge: "" });
  assert.equal(input, null);
  assert.equal(errors.monthly, "Scrie suma pe care o pui deoparte lunar.");
  assert.equal(errors.rate, "Scrie dobânda anuală.");
  assert.equal(errors.endAge, "Scrie vârsta de final.");
});

const MONTHLY_ERROR = "Suma lunară trebuie să fie între 1 și 100.000 lei.";

test("validare: 0 și valori negative sunt semnalate", () => {
  assert.equal(
    validateCompound({ monthly: "0", rate: "5", endAge: "65" }).errors.monthly,
    MONTHLY_ERROR,
  );
  assert.equal(
    validateCompound({ monthly: "-100", rate: "5", endAge: "65" }).errors.monthly,
    MONTHLY_ERROR,
  );
  assert.equal(
    validateCompound({ monthly: "100", rate: "-1", endAge: "65" }).errors.rate,
    "Dobânda trebuie să fie între 0 și 100%.",
  );
});

test("validare: dobânda 0% e permisă", () => {
  assert.deepEqual(validateCompound({ monthly: "100", rate: "0", endAge: "65" }).errors, {});
});

test("validare: text și vârste în afara limitelor", () => {
  assert.equal(
    validateCompound({ monthly: "abc", rate: "5", endAge: "65" }).errors.monthly,
    "Scrie o sumă validă, de exemplu 200 sau 150,50.",
  );
  assert.equal(
    validateCompound({ monthly: "100", rate: "5", endAge: "30" }).errors.endAge,
    "Vârsta de final trebuie să fie între 31 și 100 de ani.",
  );
  assert.equal(
    validateCompound({ monthly: "100", rate: "5", endAge: "65,5" }).errors.endAge,
    "Vârsta trebuie să fie un număr întreg.",
  );
});

test("validare: suma lunară între 1 și 100.000 lei (decizie PO)", () => {
  for (const monthly of ["1", "100000", "100000,00"]) {
    assert.deepEqual(validateCompound({ monthly, rate: "5", endAge: "65" }).errors, {}, monthly);
  }
  for (const monthly of ["0,99", "100000,01", "100001"]) {
    const { errors, input } = validateCompound({ monthly, rate: "5", endAge: "65" });
    assert.equal(errors.monthly, MONTHLY_ERROR, monthly);
    assert.equal(input, null);
  }
});

test("validare: dobânda între 0 și 100%, vârsta de final între 31 și 100 de ani", () => {
  assert.deepEqual(validateCompound({ monthly: "100", rate: "100", endAge: "100" }).errors, {});
  assert.deepEqual(validateCompound({ monthly: "100", rate: "0", endAge: "31" }).errors, {});
  assert.equal(
    validateCompound({ monthly: "100", rate: "100,01", endAge: "65" }).errors.rate,
    "Dobânda trebuie să fie între 0 și 100%.",
  );
  assert.equal(
    validateCompound({ monthly: "100", rate: "5", endAge: "101" }).errors.endAge,
    "Vârsta de final trebuie să fie între 31 și 100 de ani.",
  );
});

test("validare: suma lunară are cel mult 2 zecimale („1.000” nu e citit ca 1 leu)", () => {
  assert.deepEqual(validateCompound({ monthly: "150.5", rate: "5", endAge: "65" }).errors, {});
  for (const monthly of ["1.000", "100,505"]) {
    const { errors, input } = validateCompound({ monthly, rate: "5", endAge: "65" });
    assert.equal(errors.monthly, "Scrie o sumă validă, de exemplu 200 sau 150,50.", monthly);
    assert.equal(input, null);
  }
  // Dobânda poate avea mai multe zecimale.
  assert.deepEqual(validateCompound({ monthly: "100", rate: "4,125", endAge: "65" }).errors, {});
});

test("validare: un număr foarte lung (Infinity) e respins, nu ajunge în calcul", () => {
  const huge = "9".repeat(400);
  assert.equal(Number(huge), Infinity);
  const { errors, input } = validateCompound({ monthly: huge, rate: huge, endAge: huge });
  assert.equal(input, null);
  assert.equal(errors.monthly, "Scrie o sumă validă, de exemplu 200 sau 150,50.");
  assert.equal(errors.rate, "Scrie un procent valid, de exemplu 5 sau 4,5.");
  assert.equal(errors.endAge, "Vârsta trebuie să fie un număr întreg.");
});

test("la limitele maxime rezultatul e un număr finit", () => {
  const { input } = validateCompound({ monthly: "100000", rate: "100", endAge: "100" });
  const points = growthByAge(input.monthly, input.annualRate, input.endAge);
  assert.ok(points.every((point) => Number.isFinite(point.early) && Number.isFinite(point.late)));
});

test("scrierea se oprește doar peste maxim, nu sub minim", () => {
  assert.equal(exceedsMaximum("monthly", "100000"), false);
  assert.equal(exceedsMaximum("monthly", "100000,5"), true);
  assert.equal(exceedsMaximum("monthly", "100000000"), true);
  assert.equal(exceedsMaximum("monthly", "9".repeat(400)), true);
  assert.equal(exceedsMaximum("rate", "100"), false);
  assert.equal(exceedsMaximum("rate", "101"), true);
  assert.equal(exceedsMaximum("endAge", "100"), false);
  assert.equal(exceedsMaximum("endAge", "101"), true);
  // Sub minim, sau încă în timp ce scrii, nu se oprește nimic.
  for (const [field, text] of [
    ["endAge", "6"],
    ["monthly", "0"],
    ["monthly", "-5"],
    ["rate", "4,"],
    ["monthly", ""],
    ["monthly", "abc"],
  ]) {
    assert.equal(exceedsMaximum(field, text), false, `${field}: ${text}`);
  }
});
