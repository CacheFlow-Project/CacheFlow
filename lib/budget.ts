export type BudgetInput = {
  income: number;
  rent: number;
  utilities: number;
  food: number;
  transport: number;
  other: number;
};

export type ExpenseField = Exclude<keyof BudgetInput, "income">;

export const EXPENSE_FIELDS: readonly ExpenseField[] = [
  "rent",
  "utilities",
  "food",
  "transport",
  "other",
];

/** Suma tuturor cheltuielilor lunare. */
export function totalExpenses(input: BudgetInput): number {
  return EXPENSE_FIELDS.reduce((sum, field) => sum + input[field], 0);
}

/** Soldul rămas: venitul minus toate cheltuielile. Poate fi negativ. */
export function calculateBalance(input: BudgetInput): number {
  return input.income - totalExpenses(input);
}

/**
 * Spune dacă textul dintr-un câmp de sumă depășește limita simulatorului
 * (BUDGET_MAX_AMOUNT_LEI). Acceptă virgulă sau punct la zecimale; câmpul gol nu depășește.
 */
export function exceedsMaxAmount(text: string, maxLei: number): boolean {
  const amount = Number(text.replace(",", "."));
  return Number.isFinite(amount) && amount > maxLei;
}
