// Logică pură pentru „Bugetul meu" (#93, schema #68/#171): validarea lunii, conversia
// lună↔dată, grupurile 50/30/20 și calculul sumei nealocate + avertismentul de
// supra-alocare. Fără acces la baza de date, ca să fie testabilă.

/**
 * Grupurile pentru regula 50/30/20 (FE #65). Valorile stocate NU au diacritice
 * (constrângerea din schema #171 e `('nevoi', 'dorinte', 'economii')`); eticheta
 * afișată („Dorințe") rămâne treaba interfeței.
 */
export type BudgetGroup = "nevoi" | "dorinte" | "economii";

export const BUDGET_GROUPS: readonly BudgetGroup[] = ["nevoi", "dorinte", "economii"];

export function isValidGroup(value: string): value is BudgetGroup {
  return (BUDGET_GROUPS as readonly string[]).includes(value);
}

/** Suma maximă acceptată: coloanele sunt NUMERIC(12, 2) → max 9.999.999.999,99. */
export const MAX_BUDGET_AMOUNT = 9_999_999_999.99;

/** Luna în format „AAAA-LL" (ex. „2026-12"), lună între 01 și 12. */
export const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

export function isValidMonth(month: string): boolean {
  return MONTH_PATTERN.test(month);
}

/** „AAAA-LL" → „AAAA-LL-01" (prima zi a lunii, cum cere coloana `month` din #171). */
export function monthToFirstDay(month: string): string {
  return `${month}-01`;
}

/** „AAAA-LL-ZZ" (data din DB) → „AAAA-LL" pentru API. */
export function firstDayToMonth(date: string): string {
  return date.slice(0, 7);
}

export type AllocationSummary = {
  /** Suma tuturor alocărilor pe categorii. */
  totalAllocated: number;
  /** Venitul minus alocările. Poate fi negativ (supra-alocare). */
  unallocated: number;
  /** Totalul alocat depășește venitul. Avertisment, NU blocare (regulă de produs). */
  overAllocated: boolean;
};

/** Sumă în lei → bani (întreg), ca să evităm erorile de virgulă mobilă. */
function toBani(value: number): number {
  return Math.round(value * 100);
}

/**
 * Rezumatul alocărilor față de venit: cât e alocat, cât a rămas nealocat și dacă s-a
 * depășit. Calculul se face în bani (întregi), ca 1000,10 + 0,20 față de 1000,30 să nu
 * dea un avertisment fals din cauza aritmeticii cu float.
 */
export function summarizeAllocations(
  income: number,
  allocations: readonly number[],
): AllocationSummary {
  const incomeBani = toBani(income);
  const totalBani = allocations.reduce((sum, value) => sum + toBani(value), 0);
  return {
    totalAllocated: totalBani / 100,
    unallocated: (incomeBani - totalBani) / 100,
    overAllocated: totalBani > incomeBani,
  };
}
