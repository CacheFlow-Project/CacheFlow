"use server";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { MAX_BUDGET_AMOUNT, monthToFirstDay, type BudgetGroup } from "@/lib/budget-month";
import { isDateInMonth, isPositiveAmount, previousMonth } from "@/lib/expenses";
import {
  getOwnedBudgetId,
  requireMonth,
  requireOwnedCategory,
  requireUserId,
} from "./budget-access";

export type ExpenseInput = {
  categoryId: string;
  amount: number;
  /** Data cheltuielii, „AAAA-LL-ZZ”, din luna bugetului. */
  spentOn: string;
  note?: string;
};

export type Expense = {
  id: string;
  categoryId: string;
  amount: number;
  spentOn: string;
  note: string | null;
};

export type CategorySummary = {
  categoryId: string;
  name: string;
  group: BudgetGroup;
  allocated: number;
  spent: number;
  /** Alocat minus cheltuit. Negativ = categoria e depășită. */
  remaining: number;
};

export type BudgetSummary = {
  month: string;
  income: number;
  totalAllocated: number;
  unallocated: number;
  totalSpent: number;
  /** Venitul minus cheltuielile. */
  totalRemaining: number;
  categories: CategorySummary[];
};

export type CopyMonthResult =
  | { copied: true }
  /**
   * - `no_previous`: luna trecută nu are buget;
   * - `needs_confirmation`: luna are deja buget; se reapelează cu `overwrite: true`;
   * - `has_expenses`: luna are deja cheltuieli, iar suprascrierea le-ar șterge.
   */
  | { copied: false; reason: "no_previous" | "needs_confirmation" | "has_expenses" };

/** Validează cheltuiala și întoarce valorile de salvat, plus luna bugetului. */
async function validateExpense(userId: string, input: ExpenseInput) {
  if (!isPositiveAmount(input.amount)) {
    throw new Error("Suma trebuie să fie mai mare decât zero.");
  }
  if (input.amount > MAX_BUDGET_AMOUNT) {
    throw new Error("Suma este prea mare.");
  }
  // Categoria trebuie să fie a userului; luna ei e luna în care trebuie să cadă data.
  const { month } = await requireOwnedCategory(userId, input.categoryId);
  if (!isDateInMonth(input.spentOn, month)) {
    throw new Error("Data trebuie să fie din luna bugetului.");
  }
  return {
    month,
    values: {
      category_id: input.categoryId,
      amount: input.amount,
      spent_on: input.spentOn,
      note: input.note?.trim() || null,
    },
  };
}

/** Adaugă o cheltuială și întoarce totalurile actualizate ale lunii. */
export async function addExpense(input: ExpenseInput): Promise<BudgetSummary> {
  const userId = await requireUserId();
  const { month, values } = await validateExpense(userId, input);

  const admin = createAdminClient();
  const { error } = await admin.from("expenses").insert({ user_id: userId, ...values });
  if (error) {
    throw new Error(`Nu am putut salva cheltuiala: ${error.message}`);
  }
  return getBudgetSummary(month);
}

/** Modifică o cheltuială proprie și întoarce totalurile actualizate ale lunii. */
export async function updateExpense(
  expenseId: string,
  input: ExpenseInput,
): Promise<BudgetSummary> {
  const userId = await requireUserId();
  const { month, values } = await validateExpense(userId, input);

  // Filtrul pe user_id e obligatoriu: service_role ocolește RLS.
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("expenses")
    .update(values)
    .eq("id", expenseId)
    .eq("user_id", userId)
    .select("id");
  if (error) {
    throw new Error(`Nu am putut modifica cheltuiala: ${error.message}`);
  }
  if (data.length === 0) {
    throw new Error("Cheltuiala nu există sau nu îți aparține.");
  }
  return getBudgetSummary(month);
}

/** Șterge o cheltuială proprie și întoarce totalurile actualizate ale lunii. */
export async function deleteExpense(expenseId: string): Promise<BudgetSummary> {
  const userId = await requireUserId();
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("expenses")
    .delete()
    .eq("id", expenseId)
    .eq("user_id", userId)
    .select("category_id");
  if (error) {
    throw new Error(`Nu am putut șterge cheltuiala: ${error.message}`);
  }
  if (data.length === 0) {
    throw new Error("Cheltuiala nu există sau nu îți aparține.");
  }
  const { month } = await requireOwnedCategory(userId, String(data[0].category_id));
  return getBudgetSummary(month);
}

/** Cheltuielile lunii, cele mai recente primele (pentru lista cu editare și ștergere). */
export async function getExpenses(month: string): Promise<Expense[]> {
  requireMonth(month);
  const userId = await requireUserId();
  const budgetId = await getOwnedBudgetId(userId, month);
  if (!budgetId) {
    return [];
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("expenses")
    .select("id, category_id, amount, spent_on, note, budget_categories!inner(budget_id)")
    .eq("budget_categories.budget_id", budgetId)
    .order("spent_on", { ascending: false })
    .order("id", { ascending: false });
  if (error) {
    throw new Error(`Nu am putut încărca cheltuielile: ${error.message}`);
  }
  return (data ?? []).map((row) => ({
    id: String(row.id),
    categoryId: String(row.category_id),
    amount: Number(row.amount),
    spentOn: row.spent_on as string,
    note: row.note as string | null,
  }));
}

/**
 * Alocat / cheltuit / rămas pe fiecare categorie, plus totalurile lunii. Sumele le
 * calculează baza de date (`budget_summary` și `budget_overview`, #68), din cheltuielile
 * salvate. Fără buget pe luna dată, totul e zero.
 */
export async function getBudgetSummary(month: string): Promise<BudgetSummary> {
  requireMonth(month);
  const userId = await requireUserId();
  const budgetId = await getOwnedBudgetId(userId, month);
  if (!budgetId) {
    return {
      month,
      income: 0,
      totalAllocated: 0,
      unallocated: 0,
      totalSpent: 0,
      totalRemaining: 0,
      categories: [],
    };
  }

  // Clientul de sesiune: funcțiile rulează cu drepturile userului, deci RLS se aplică.
  const supabase = await createClient();
  const [overview, categories] = await Promise.all([
    supabase.rpc("budget_overview", { p_budget_id: budgetId }).single(),
    supabase.rpc("budget_summary", { p_budget_id: budgetId }),
  ]);
  const error = overview.error ?? categories.error;
  if (error) {
    throw new Error(`Nu am putut calcula totalurile: ${error.message}`);
  }

  const totals = overview.data as {
    income: number;
    total_allocated: number;
    unallocated: number;
    total_spent: number;
    total_remaining: number;
  };
  const rows = (categories.data ?? []) as {
    category_id: number;
    name: string;
    group: BudgetGroup;
    allocated: number;
    spent: number;
    remaining: number;
  }[];

  return {
    month,
    income: Number(totals.income),
    totalAllocated: Number(totals.total_allocated),
    unallocated: Number(totals.unallocated),
    totalSpent: Number(totals.total_spent),
    totalRemaining: Number(totals.total_remaining),
    categories: rows.map((row) => ({
      categoryId: String(row.category_id),
      name: row.name,
      group: row.group,
      allocated: Number(row.allocated),
      spent: Number(row.spent),
      remaining: Number(row.remaining),
    })),
  };
}

/**
 * Copiază în luna dată venitul și categoriile (cu alocări) din luna trecută, fără cheltuieli.
 * Un buget existent se înlocuiește doar cu `overwrite: true` și doar dacă nu are cheltuieli:
 * ștergerea categoriilor le-ar șterge și pe ele (ON DELETE CASCADE).
 */
export async function copyPreviousMonth(
  month: string,
  overwrite = false,
): Promise<CopyMonthResult> {
  requireMonth(month);
  const userId = await requireUserId();
  const admin = createAdminClient();

  const { data: source, error: sourceError } = await admin
    .from("budgets")
    .select("income, budget_categories(name, group, allocated, position)")
    .eq("user_id", userId)
    .eq("month", monthToFirstDay(previousMonth(month)))
    .maybeSingle();
  if (sourceError) {
    throw new Error(`Nu am putut citi bugetul lunii trecute: ${sourceError.message}`);
  }
  if (!source) {
    return { copied: false, reason: "no_previous" };
  }

  const existingId = await getOwnedBudgetId(userId, month);
  if (existingId) {
    if (overwrite !== true) {
      return { copied: false, reason: "needs_confirmation" };
    }
    return overwriteBudget(existingId, source.income, source.budget_categories);
  }

  const { data: created, error: createError } = await admin
    .from("budgets")
    .insert({ user_id: userId, month: monthToFirstDay(month), income: source.income })
    .select("id")
    .single();
  // 23505: bugetul lunii s-a creat între timp (dublu-click), deci nu îl suprascriem.
  if (createError?.code === "23505") {
    return { copied: false, reason: "needs_confirmation" };
  }
  if (createError) {
    throw new Error(`Nu am putut crea bugetul: ${createError.message}`);
  }

  const { error: copyError } = await admin
    .from("budget_categories")
    .insert(source.budget_categories.map((row) => ({ ...row, budget_id: created.id })));
  if (copyError) {
    // Nu lăsăm în urmă un buget fără categorii.
    await admin.from("budgets").delete().eq("id", created.id);
    throw new Error(`Nu am putut copia categoriile: ${copyError.message}`);
  }
  return { copied: true };
}

type CategoryCopy = { name: string; group: string; allocated: number; position: number };

/**
 * Înlocuiește venitul și categoriile unui buget fără cheltuieli. Categoriile vechi se șterg
 * ultimele; dacă un pas eșuează, cele noi se scot și bugetul rămâne cu categoriile lui.
 */
async function overwriteBudget(
  budgetId: string,
  income: number,
  categories: CategoryCopy[],
): Promise<CopyMonthResult> {
  const admin = createAdminClient();
  const { data: old, error: oldError } = await admin
    .from("budget_categories")
    .select("id, expenses(id)")
    .eq("budget_id", budgetId);
  if (oldError) {
    throw new Error(`Nu am putut verifica bugetul existent: ${oldError.message}`);
  }
  if (old.some((category) => category.expenses.length > 0)) {
    return { copied: false, reason: "has_expenses" };
  }

  const { data: added, error: addError } = await admin
    .from("budget_categories")
    .insert(categories.map((row) => ({ ...row, budget_id: budgetId })))
    .select("id");
  if (addError) {
    throw new Error(`Nu am putut copia categoriile: ${addError.message}`);
  }

  const { error: deleteError } = await admin
    .from("budget_categories")
    .delete()
    .in(
      "id",
      old.map((category) => category.id),
    );
  if (deleteError) {
    await admin
      .from("budget_categories")
      .delete()
      .in(
        "id",
        added.map((category) => category.id),
      );
    throw new Error(`Nu am putut înlocui categoriile: ${deleteError.message}`);
  }

  const { error: incomeError } = await admin
    .from("budgets")
    .update({ income, updated_at: new Date().toISOString() })
    .eq("id", budgetId);
  if (incomeError) {
    throw new Error(
      `Categoriile au fost copiate, dar venitul nu a putut fi salvat: ${incomeError.message}`,
    );
  }
  return { copied: true };
}
