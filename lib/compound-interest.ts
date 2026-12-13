// Dobânda compusă (#18): cât strângi dacă pui deoparte lunar de la 18 ani față de 30 de ani.
// Funcții pure, fără acces la baza de date, ca să poată fi testate unitar.
// Formula din tichet: valoare = P · ((1 + r/12)^n − 1) / (r/12), cu n = numărul de luni.

export const EARLY_START_AGE = 18;
export const LATE_START_AGE = 30;

// Limitele de mai jos sunt decizia PO din review-ul PR-ului #165.
/** Suma lunară, în lei: între 1 și 100.000, ca la simulatorul de buget (#148). */
export const MIN_MONTHLY_LEI = 1;
export const MAX_MONTHLY_LEI = 100_000;
/** Limitele vârstei de final: după 30 de ani, ca ambele curbe să existe. */
export const MIN_END_AGE = LATE_START_AGE + 1;
export const MAX_END_AGE = 100;
/** Limitele dobânzii anuale, în procente. */
export const MAX_RATE_PERCENT = 100;

/**
 * Valoarea strânsă după `months` depuneri lunare de `monthly` lei, cu dobânda anuală
 * `annualRate` (ex. 0,05 pentru 5%), capitalizată lunar.
 */
export function futureValue(monthly: number, annualRate: number, months: number): number {
  if (months <= 0) return 0;
  const monthlyRate = annualRate / 12;
  // Fără dobândă formula ar împărți la zero; atunci valoarea e doar suma depusă.
  if (monthlyRate === 0) return monthly * months;
  return monthly * ((Math.pow(1 + monthlyRate, months) - 1) / monthlyRate);
}

/** Cât pui din buzunar dacă depui lunar de la `startAge` până la `endAge`. */
export function totalDeposited(monthly: number, startAge: number, endAge: number): number {
  return monthly * Math.max(0, (endAge - startAge) * 12);
}

export type GrowthPoint = {
  age: number;
  /** Valoarea dacă ai început la 18 ani. */
  early: number;
  /** Valoarea dacă ai început la 30 de ani (0 înainte de 30). */
  late: number;
};

/** Valorile ambelor curbe la fiecare vârstă, de la 18 ani până la vârsta de final. */
export function growthByAge(monthly: number, annualRate: number, endAge: number): GrowthPoint[] {
  const points: GrowthPoint[] = [];
  for (let age = EARLY_START_AGE; age <= endAge; age++) {
    points.push({
      age,
      early: futureValue(monthly, annualRate, (age - EARLY_START_AGE) * 12),
      late: futureValue(monthly, annualRate, Math.max(0, (age - LATE_START_AGE) * 12)),
    });
  }
  return points;
}

export type CompoundFields = "monthly" | "rate" | "endAge";

const MAXIMUMS: Record<CompoundFields, number> = {
  monthly: MAX_MONTHLY_LEI,
  rate: MAX_RATE_PERCENT,
  endAge: MAX_END_AGE,
};

/**
 * Valoarea scrisă trece de maximul câmpului. Formularul o folosește ca să nu lase scrierea
 * să continue peste limită, ca la simulatorul de buget (#148). Minimul nu se poate verifica
 * așa: ca să scrii „65” treci prin „6”, deci minimul se verifică la ieșirea din câmp.
 */
export function exceedsMaximum(field: CompoundFields, text: string): boolean {
  return Number(text.trim().replace(",", ".")) > MAXIMUMS[field];
}

export type CompoundInput = {
  monthly: number;
  /** Dobânda anuală ca fracție (5% → 0,05). */
  annualRate: number;
  endAge: number;
};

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
export function validateCompound(values: Record<CompoundFields, string>): {
  errors: Partial<Record<CompoundFields, string>>;
  input: CompoundInput | null;
} {
  const errors: Partial<Record<CompoundFields, string>> = {};

  const monthly = parseNumber(values.monthly, MONEY_PATTERN);
  if (!values.monthly.trim()) {
    errors.monthly = "Scrie suma pe care o pui deoparte lunar.";
  } else if (monthly === null) {
    errors.monthly = "Scrie o sumă validă, de exemplu 200 sau 150,50.";
  } else if (monthly < MIN_MONTHLY_LEI || monthly > MAX_MONTHLY_LEI) {
    errors.monthly = `Suma lunară trebuie să fie între ${MIN_MONTHLY_LEI} și ${MAX_MONTHLY_LEI.toLocaleString("ro-RO")} lei.`;
  }

  const rate = parseNumber(values.rate);
  if (!values.rate.trim()) {
    errors.rate = "Scrie dobânda anuală.";
  } else if (rate === null) {
    errors.rate = "Scrie un procent valid, de exemplu 5 sau 4,5.";
  } else if (rate < 0 || rate > MAX_RATE_PERCENT) {
    errors.rate = `Dobânda trebuie să fie între 0 și ${MAX_RATE_PERCENT}%.`;
  }

  const endAge = parseNumber(values.endAge);
  if (!values.endAge.trim()) {
    errors.endAge = "Scrie vârsta de final.";
  } else if (endAge === null || !Number.isInteger(endAge)) {
    errors.endAge = "Vârsta trebuie să fie un număr întreg.";
  } else if (endAge < MIN_END_AGE || endAge > MAX_END_AGE) {
    errors.endAge = `Vârsta de final trebuie să fie între ${MIN_END_AGE} și ${MAX_END_AGE} de ani.`;
  }

  if (Object.keys(errors).length > 0 || monthly === null || rate === null || endAge === null) {
    return { errors, input: null };
  }
  return { errors, input: { monthly, annualRate: rate / 100, endAge } };
}
