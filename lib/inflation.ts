// Simulatorul de inflație (#19): cât valorează o sumă peste câțiva ani din cauza inflației.
// Funcții pure, fără acces la baza de date, ca să poată fi testate unitar.
// Formula din tichet: putere de cumpărare = sumă / (1 + i)^ani.

// Limitele de mai jos urmează deciziile PO de la #148 și #165 (sume între 1 și 100.000 lei,
// procente între 0 și 100%). Pentru numărul de ani nu există o decizie; e propunerea din PR.
/** Suma, în lei: între 1 și 100.000, ca la simulatorul de buget și la dobânda compusă. */
export const MIN_AMOUNT_LEI = 1;
export const MAX_AMOUNT_LEI = 100_000;
/** Numărul de ani: un număr întreg între 1 și 100. */
export const MIN_YEARS = 1;
export const MAX_YEARS = 100;
/** Rata medie a inflației, în procente: între 0 și 100. */
export const MAX_RATE_PERCENT = 100;

export type InflationResult = {
  /** Cât poți cumpăra la final cu suma de azi, în lei de azi. */
  purchasingPower: number;
  /** Cât s-a „pierdut”, în lei. */
  lostLei: number;
  /** Cât s-a „pierdut”, în procente din sumă. */
  lostPercent: number;
};

/** Puterea de cumpărare a sumei după `years` ani cu inflația anuală `annualRate` (ex. 0,05). */
export function purchasingPower(amount: number, annualRate: number, years: number): number {
  return amount / Math.pow(1 + annualRate, years);
}

export function inflationResult(
  amount: number,
  annualRate: number,
  years: number,
): InflationResult {
  const power = purchasingPower(amount, annualRate, years);
  const lostLei = amount - power;
  return { purchasingPower: power, lostLei, lostPercent: (lostLei / amount) * 100 };
}

export type InflationFields = "amount" | "years" | "rate";

export type InflationInput = {
  amount: number;
  years: number;
  /** Inflația anuală ca fracție (5% → 0,05). */
  annualRate: number;
};

const MAXIMUMS: Record<InflationFields, number> = {
  amount: MAX_AMOUNT_LEI,
  years: MAX_YEARS,
  rate: MAX_RATE_PERCENT,
};

/**
 * Valoarea scrisă trece de maximul câmpului. Formularul o folosește ca să nu lase scrierea
 * să continue peste limită, ca la simulatorul de buget (#148) și la dobânda compusă (#18).
 * Minimul nu se poate verifica așa: ca să scrii „10” treci prin „1”, deci minimul se
 * verifică la ieșirea din câmp.
 */
export function exceedsMaximum(field: InflationFields, text: string): boolean {
  return Number(text.trim().replace(",", ".")) > MAXIMUMS[field];
}

// Cifre, opțional cu virgulă sau punct ca separator zecimal; minusul e acceptat aici
// doar ca să putem spune clar că valorile negative nu sunt permise.
const NUMBER_PATTERN = /^-?\d+([.,]\d+)?$/;
// Suma de bani are cel mult 2 zecimale, ca la simulatorul de buget. Altfel „1.000” ar fi
// citit ca 1 leu, nu ca o mie; cu regula asta e semnalat ca sumă invalidă.
const MONEY_PATTERN = /^-?\d+([.,]\d{1,2})?$/;

function parseNumber(text: string, pattern = NUMBER_PATTERN): number | null {
  const value = text.trim();
  if (!pattern.test(value)) return null;
  const number = Number(value.replace(",", "."));
  // Un șir foarte lung de cifre devine Infinity; îl tratăm ca valoare invalidă.
  return Number.isFinite(number) ? number : null;
}

/** Verifică valorile din formular; întoarce erorile pe câmpuri sau datele gata de calcul. */
export function validateInflation(values: Record<InflationFields, string>): {
  errors: Partial<Record<InflationFields, string>>;
  input: InflationInput | null;
} {
  const errors: Partial<Record<InflationFields, string>> = {};

  const amount = parseNumber(values.amount, MONEY_PATTERN);
  if (!values.amount.trim()) {
    errors.amount = "Scrie suma.";
  } else if (amount === null) {
    errors.amount = "Scrie o sumă validă, de exemplu 1000 sau 250,50.";
  } else if (amount < MIN_AMOUNT_LEI || amount > MAX_AMOUNT_LEI) {
    errors.amount = `Suma trebuie să fie între ${MIN_AMOUNT_LEI} și ${MAX_AMOUNT_LEI.toLocaleString("ro-RO")} lei.`;
  }

  const years = parseNumber(values.years);
  if (!values.years.trim()) {
    errors.years = "Scrie numărul de ani.";
  } else if (years === null || !Number.isInteger(years)) {
    errors.years = "Numărul de ani trebuie să fie un număr întreg.";
  } else if (years < MIN_YEARS || years > MAX_YEARS) {
    errors.years = `Numărul de ani trebuie să fie între ${MIN_YEARS} și ${MAX_YEARS}.`;
  }

  const rate = parseNumber(values.rate);
  if (!values.rate.trim()) {
    errors.rate = "Scrie rata medie a inflației.";
  } else if (rate === null) {
    errors.rate = "Scrie un procent valid, de exemplu 5 sau 4,5.";
  } else if (rate < 0 || rate > MAX_RATE_PERCENT) {
    errors.rate = `Inflația trebuie să fie între 0 și ${MAX_RATE_PERCENT}%.`;
  }

  if (Object.keys(errors).length > 0 || amount === null || years === null || rate === null) {
    return { errors, input: null };
  }
  return { errors, input: { amount, years, annualRate: rate / 100 } };
}
