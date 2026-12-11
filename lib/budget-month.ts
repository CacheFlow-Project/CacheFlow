// Logică pură pentru „Bugetul meu" (#93, schema #68): validarea lunii, conversia
// lună↔dată, grupurile 50/30/20, categoriile implicite și calculul sumei nealocate
// + avertismentul de supra-alocare. Fără acces la baza de date, ca să fie testabilă.

/** Grupurile pentru regula 50/30/20 (FE #65). */
export type BudgetGroup = "nevoi" | "dorințe" | "economii";

export const BUDGET_GROUPS: readonly BudgetGroup[] = ["nevoi", "dorințe", "economii"];

export function isValidGroup(value: string): value is BudgetGroup {
  return (BUDGET_GROUPS as readonly string[]).includes(value);
}

export type DefaultCategory = { name: string; group: BudgetGroup };

/** Categoriile implicite create la primul buget al unei luni (story #64). */
export const DEFAULT_BUDGET_CATEGORIES: readonly DefaultCategory[] = [
  { name: "Chirie", group: "nevoi" },
  { name: "Utilități", group: "nevoi" },
  { name: "Mâncare", group: "nevoi" },
  { name: "Transport", group: "nevoi" },
  { name: "Economii", group: "economii" },
  { name: "Timp liber", group: "dorințe" },
  { name: "Altele", group: "dorințe" },
];

/** Luna în format „AAAA-LL" (ex. „2026-12"), lună între 01 și 12. */
export const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

export function isValidMonth(month: string): boolean {
  return MONTH_PATTERN.test(month);
}

/** „AAAA-LL" → „AAAA-LL-01" (prima zi a lunii, cum cere coloana `month` din #68). */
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

/** Rezumatul alocărilor față de venit: cât e alocat, cât a rămas nealocat și dacă s-a depășit. */
export function summarizeAllocations(
  income: number,
  allocations: readonly number[],
): AllocationSummary {
  const totalAllocated = allocations.reduce((sum, value) => sum + value, 0);
  const unallocated = income - totalAllocated;
  return { totalAllocated, unallocated, overAllocated: totalAllocated > income };
}
