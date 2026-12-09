// Calculatorul „câte ore de muncă costă” (#17): cât muncești pentru un obiect.
// Funcții pure, fără acces la baza de date, ca să poată fi testate unitar.
// Calcul: câștig pe oră = salariu net / ore lucrate pe lună; ore = preț / câștig pe oră.

// Limitele urmează deciziile PO de la #148 și #165 (sume între 1 și 100.000 lei).
// Pentru orele pe lună nu există o decizie; e propunerea din PR (cel mult orele unei luni).
/** Prețul și salariul, în lei: între 1 și 100.000. */
export const MIN_AMOUNT_LEI = 1;
export const MAX_AMOUNT_LEI = 100_000;
/** Ore lucrate pe lună: un număr întreg între 1 și 744 (31 de zile × 24 de ore). */
export const MIN_MONTHLY_HOURS = 1;
export const MAX_MONTHLY_HOURS = 744;
/** Valoarea implicită pentru orele lucrate pe lună (din tichet). */
export const DEFAULT_MONTHLY_HOURS = 168;
/**
 * O zi de muncă are 8 ore: norma întreagă din Codul muncii, cum explică și întrebarea
 * despre norma de lucru din Nivelul 3 (content/level-3.json).
 */
export const HOURS_PER_WORKDAY = 8;

export type WorkHoursResult = {
  /** Câte ore de muncă costă obiectul. */
  hours: number;
  /** Câte zile de muncă (de 8 ore) costă obiectul. */
  days: number;
};

export function workHours(price: number, netSalary: number, monthlyHours: number): WorkHoursResult {
  const hours = price / (netSalary / monthlyHours);
  return { hours, days: hours / HOURS_PER_WORKDAY };
}

export type WorkHoursFields = "price" | "salary" | "monthlyHours";

export type WorkHoursInput = {
  price: number;
  salary: number;
  monthlyHours: number;
};

const MAXIMUMS: Record<WorkHoursFields, number> = {
  price: MAX_AMOUNT_LEI,
  salary: MAX_AMOUNT_LEI,
  monthlyHours: MAX_MONTHLY_HOURS,
};

/**
 * Valoarea scrisă trece de maximul câmpului. Formularul o folosește ca să nu lase scrierea
 * să continue peste limită, ca la celelalte instrumente (#148, #18, #19). Minimul se
 * verifică la ieșirea din câmp: ca să scrii „168” treci prin „1”.
 */
export function exceedsMaximum(field: WorkHoursFields, text: string): boolean {
  return Number(text.trim().replace(",", ".")) > MAXIMUMS[field];
}

// Cifre, opțional cu virgulă sau punct ca separator zecimal; minusul e acceptat aici
// doar ca să putem spune clar că valorile negative nu sunt permise.
const NUMBER_PATTERN = /^-?\d+([.,]\d+)?$/;
// Sumele de bani au cel mult 2 zecimale, ca la simulatorul de buget. Altfel „1.000” ar fi
// citit ca 1 leu, nu ca o mie; cu regula asta e semnalat ca sumă invalidă.
const MONEY_PATTERN = /^-?\d+([.,]\d{1,2})?$/;

function parseNumber(text: string, pattern = NUMBER_PATTERN): number | null {
  const value = text.trim();
  if (!pattern.test(value)) return null;
  const number = Number(value.replace(",", "."));
  // Un șir foarte lung de cifre devine Infinity; îl tratăm ca valoare invalidă.
  return Number.isFinite(number) ? number : null;
}

function amountError(text: string, amount: number | null, emptyMessage: string) {
  if (!text.trim()) return emptyMessage;
  if (amount === null) return "Scrie o sumă validă, de exemplu 250 sau 99,90.";
  if (amount < MIN_AMOUNT_LEI || amount > MAX_AMOUNT_LEI) {
    return `Suma trebuie să fie între ${MIN_AMOUNT_LEI} și ${MAX_AMOUNT_LEI.toLocaleString("ro-RO")} lei.`;
  }
  return undefined;
}

/** Verifică valorile din formular; întoarce erorile pe câmpuri sau datele gata de calcul. */
export function validateWorkHours(values: Record<WorkHoursFields, string>): {
  errors: Partial<Record<WorkHoursFields, string>>;
  input: WorkHoursInput | null;
} {
  const errors: Partial<Record<WorkHoursFields, string>> = {};

  const price = parseNumber(values.price, MONEY_PATTERN);
  const priceError = amountError(values.price, price, "Scrie prețul.");
  if (priceError) errors.price = priceError;

  const salary = parseNumber(values.salary, MONEY_PATTERN);
  const salaryError = amountError(values.salary, salary, "Scrie salariul net lunar.");
  if (salaryError) errors.salary = salaryError;

  const monthlyHours = parseNumber(values.monthlyHours);
  if (!values.monthlyHours.trim()) {
    errors.monthlyHours = "Scrie câte ore lucrezi pe lună.";
  } else if (monthlyHours === null || !Number.isInteger(monthlyHours)) {
    errors.monthlyHours = "Orele trebuie să fie un număr întreg.";
  } else if (monthlyHours < MIN_MONTHLY_HOURS || monthlyHours > MAX_MONTHLY_HOURS) {
    errors.monthlyHours = `Orele trebuie să fie între ${MIN_MONTHLY_HOURS} și ${MAX_MONTHLY_HOURS}.`;
  }

  if (
    Object.keys(errors).length > 0 ||
    price === null ||
    salary === null ||
    monthlyHours === null
  ) {
    return { errors, input: null };
  }
  return { errors, input: { price, salary, monthlyHours } };
}
