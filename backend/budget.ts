"use server";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  DEFAULT_BUDGET_CATEGORIES,
  isValidMonth,
  isValidGroup,
  monthToFirstDay,
  summarizeAllocations,
  type BudgetGroup,
} from "@/lib/budget-month";

export type BudgetCategory = {
  id: string;
  name: string;
  group: BudgetGroup;
  allocated: number;
  position: number;
};

export type Budget = {
  month: string;
  income: number;
  categories: BudgetCategory[];
  /** Suma tuturor alocărilor. */
  totalAllocated: number;
  /** Venitul minus alocările (poate fi negativ). „Cât a rămas nealocat". */
  unallocated: number;
  /** Totalul alocat depășește venitul — avertisment, nu blocare. */
  overAllocated: boolean;
};

/** Întoarce id-ul utilizatorului din sesiune. Niciodată din parametri de browser. */
async function requireUserId(): Promise<string> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    throw new Error("Neautentificat.");
  }
  return data.user.id;
}

/** Validează formatul lunii; aruncă un mesaj clar în română dacă e greșit. */
function requireMonth(month: string): void {
  if (!isValidMonth(month)) {
    throw new Error("Luna nu este validă (format AAAA-LL).");
  }
}

/** Id-ul bugetului propriu pentru luna dată, sau null dacă nu există. Citire pe server. */
async function getOwnedBudgetId(userId: string, month: string): Promise<string | null> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("budgets")
    .select("id")
    .eq("user_id", userId)
    .eq("month", monthToFirstDay(month))
    .maybeSingle();

  if (error) {
    throw new Error(`Nu am putut verifica bugetul: ${error.message}`);
  }
  return (data?.id as string | undefined) ?? null;
}

/**
 * Verifică pe server că o categorie aparține bugetului utilizatorului și întoarce
 * bugetul (id + lună „AAAA-LL"). `categoryId` vine din browser, deci îl validăm —
 * service_role ocolește RLS, așa că proprietatea o verificăm explicit.
 */
async function requireOwnedCategory(
  userId: string,
  categoryId: string,
): Promise<{ budgetId: string; month: string }> {
  const admin = createAdminClient();

  const { data: category, error } = await admin
    .from("budget_categories")
    .select("budget_id")
    .eq("id", categoryId)
    .maybeSingle();

  if (error) {
    throw new Error(`Nu am putut verifica categoria: ${error.message}`);
  }
  if (!category) {
    throw new Error("Categoria nu există sau nu îți aparține.");
  }

  const { data: budget, error: budgetError } = await admin
    .from("budgets")
    .select("user_id, month")
    .eq("id", category.budget_id)
    .maybeSingle();

  if (budgetError) {
    throw new Error(`Nu am putut verifica bugetul: ${budgetError.message}`);
  }
  if (!budget || budget.user_id !== userId) {
    throw new Error("Categoria nu există sau nu îți aparține.");
  }

  // `month` vine ca dată (prima zi a lunii); API-ul lucrează cu „AAAA-LL".
  return { budgetId: category.budget_id as string, month: String(budget.month).slice(0, 7) };
}

/**
 * Bugetul lunii pentru utilizatorul din sesiune: venitul, categoriile (ordonate) și
 * suma nealocată. Dacă nu există buget pentru lună, întoarce un buget gol (venit 0).
 * Citire cu clientul de sesiune — RLS garantează că se vede doar propriul buget.
 */
export async function getBudget(month: string): Promise<Budget> {
  requireMonth(month);
  await requireUserId();

  const supabase = await createClient();
  const { data: budgetRow, error } = await supabase
    .from("budgets")
    .select("id, income")
    .eq("month", monthToFirstDay(month))
    .maybeSingle();

  if (error) {
    throw new Error(`Nu am putut încărca bugetul: ${error.message}`);
  }

  if (!budgetRow) {
    return {
      month,
      income: 0,
      categories: [],
      totalAllocated: 0,
      unallocated: 0,
      overAllocated: false,
    };
  }

  const { data: categoryRows, error: categoriesError } = await supabase
    .from("budget_categories")
    .select("id, name, group, allocated, position")
    .eq("budget_id", budgetRow.id)
    .order("position", { ascending: true });

  if (categoriesError) {
    throw new Error(`Nu am putut încărca categoriile: ${categoriesError.message}`);
  }

  const categories: BudgetCategory[] = (categoryRows ?? []).map((row) => ({
    id: row.id as string,
    name: row.name as string,
    group: row.group as BudgetGroup,
    allocated: Number(row.allocated),
    position: row.position as number,
  }));

  const income = Number(budgetRow.income);
  const { totalAllocated, unallocated, overAllocated } = summarizeAllocations(
    income,
    categories.map((category) => category.allocated),
  );

  return { month, income, categories, totalAllocated, unallocated, overAllocated };
}

/**
 * Salvează venitul lunii. La prima salvare creează bugetul împreună cu categoriile
 * implicite; la salvările următoare actualizează doar venitul. Scriere prin service_role.
 */
export async function saveIncome(month: string, income: number): Promise<Budget> {
  requireMonth(month);
  if (!Number.isFinite(income) || income < 0) {
    throw new Error("Venitul nu poate fi negativ.");
  }
  const userId = await requireUserId();
  const admin = createAdminClient();
  const now = new Date().toISOString();

  const existingId = await getOwnedBudgetId(userId, month);

  if (existingId) {
    const { error } = await admin
      .from("budgets")
      .update({ income, updated_at: now })
      .eq("id", existingId);
    if (error) {
      throw new Error(`Nu am putut salva venitul: ${error.message}`);
    }
  } else {
    const { data: created, error } = await admin
      .from("budgets")
      .insert({ user_id: userId, month: monthToFirstDay(month), income })
      .select("id")
      .single();
    if (error || !created) {
      throw new Error(`Nu am putut crea bugetul: ${error?.message ?? "necunoscut"}`);
    }

    const { error: categoriesError } = await admin.from("budget_categories").insert(
      DEFAULT_BUDGET_CATEGORIES.map((category, index) => ({
        budget_id: created.id as string,
        name: category.name,
        group: category.group,
        allocated: 0,
        position: index,
      })),
    );
    if (categoriesError) {
      throw new Error(`Nu am putut crea categoriile implicite: ${categoriesError.message}`);
    }
  }

  return getBudget(month);
}

/** Adaugă o categorie nouă la bugetul lunii (la finalul listei), cu grupul ei. */
export async function addCategory(
  month: string,
  name: string,
  group: BudgetGroup,
): Promise<Budget> {
  requireMonth(month);
  const trimmed = name.trim();
  if (!trimmed) {
    throw new Error("Numele categoriei este obligatoriu.");
  }
  if (!isValidGroup(group)) {
    throw new Error("Grupul categoriei nu este valid (nevoi, dorințe sau economii).");
  }
  const userId = await requireUserId();

  const budgetId = await getOwnedBudgetId(userId, month);
  if (!budgetId) {
    throw new Error("Nu există buget pentru luna aceasta. Salvează întâi venitul.");
  }

  const admin = createAdminClient();

  // Poziția = după ultima categorie existentă.
  const { data: last, error: lastError } = await admin
    .from("budget_categories")
    .select("position")
    .eq("budget_id", budgetId)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (lastError) {
    throw new Error(`Nu am putut adăuga categoria: ${lastError.message}`);
  }
  const nextPosition = (last?.position ?? -1) + 1;

  const { error } = await admin.from("budget_categories").insert({
    budget_id: budgetId,
    name: trimmed,
    group,
    allocated: 0,
    position: nextPosition,
  });
  if (error) {
    if (error.code === "23505") {
      throw new Error("Există deja o categorie cu acest nume.");
    }
    throw new Error(`Nu am putut adăuga categoria: ${error.message}`);
  }

  return getBudget(month);
}

/** Redenumește o categorie a bugetului propriu. */
export async function renameCategory(categoryId: string, name: string): Promise<Budget> {
  const trimmed = name.trim();
  if (!trimmed) {
    throw new Error("Numele categoriei este obligatoriu.");
  }
  const userId = await requireUserId();
  const { month } = await requireOwnedCategory(userId, categoryId);

  const admin = createAdminClient();
  const { error } = await admin
    .from("budget_categories")
    .update({ name: trimmed, updated_at: new Date().toISOString() })
    .eq("id", categoryId);
  if (error) {
    if (error.code === "23505") {
      throw new Error("Există deja o categorie cu acest nume.");
    }
    throw new Error(`Nu am putut redenumi categoria: ${error.message}`);
  }

  return getBudget(month);
}

/** Șterge o categorie a bugetului propriu. */
export async function deleteCategory(categoryId: string): Promise<Budget> {
  const userId = await requireUserId();
  const { month } = await requireOwnedCategory(userId, categoryId);

  const admin = createAdminClient();
  const { error } = await admin.from("budget_categories").delete().eq("id", categoryId);
  if (error) {
    throw new Error(`Nu am putut șterge categoria: ${error.message}`);
  }

  return getBudget(month);
}

/** Setează suma alocată unei categorii (≥ 0). Supra-alocarea nu e blocată, doar semnalată. */
export async function setAllocation(categoryId: string, amount: number): Promise<Budget> {
  if (!Number.isFinite(amount) || amount < 0) {
    throw new Error("Suma nu poate fi negativă.");
  }
  const userId = await requireUserId();
  const { month } = await requireOwnedCategory(userId, categoryId);

  const admin = createAdminClient();
  const { error } = await admin
    .from("budget_categories")
    .update({ allocated: amount, updated_at: new Date().toISOString() })
    .eq("id", categoryId);
  if (error) {
    throw new Error(`Nu am putut salva alocarea: ${error.message}`);
  }

  return getBudget(month);
}

/**
 * Salvează toate alocările odată (folosit de „Aplică 50/30/20" din FE #65). Fiecare
 * categorie din listă trebuie să aparțină bugetului lunii; sumele ≥ 0. Supra-alocarea
 * nu e blocată, doar semnalată prin `overAllocated` în rezultat.
 */
export async function applyAllocations(
  month: string,
  list: { categoryId: string; amount: number }[],
): Promise<Budget> {
  requireMonth(month);
  const userId = await requireUserId();

  const budgetId = await getOwnedBudgetId(userId, month);
  if (!budgetId) {
    throw new Error("Nu există buget pentru luna aceasta. Salvează întâi venitul.");
  }

  for (const item of list) {
    if (!Number.isFinite(item.amount) || item.amount < 0) {
      throw new Error("Suma nu poate fi negativă.");
    }
  }

  const admin = createAdminClient();

  // Categoriile bugetului, cu toate coloanele NOT NULL (necesare la upsert).
  const { data: ownRows, error: ownError } = await admin
    .from("budget_categories")
    .select("id, budget_id, name, group, position")
    .eq("budget_id", budgetId);
  if (ownError) {
    throw new Error(`Nu am putut verifica categoriile: ${ownError.message}`);
  }
  const ownById = new Map((ownRows ?? []).map((row) => [row.id as string, row]));

  // Dedup pe categoryId (ultima valoare câștigă) — altfel upsert-ul ar atinge
  // același rând de două ori. Fiecare categorie trebuie să fie din ACEST buget.
  const amountById = new Map(list.map((item) => [item.categoryId, item.amount]));
  for (const categoryId of amountById.keys()) {
    if (!ownById.has(categoryId)) {
      throw new Error("O categorie din listă nu aparține acestui buget.");
    }
  }

  if (amountById.size > 0) {
    const now = new Date().toISOString();
    const rows = [...amountById.entries()].map(([categoryId, amount]) => {
      const current = ownById.get(categoryId);
      if (!current) {
        throw new Error("O categorie din listă nu aparține acestui buget.");
      }
      return {
        id: current.id,
        budget_id: current.budget_id,
        name: current.name,
        group: current.group,
        position: current.position,
        allocated: amount,
        updated_at: now,
      };
    });

    // Un singur upsert = o singură instrucțiune/tranzacție: ori se aplică TOATE
    // alocările, ori niciuna (fără stare parțială dacă un rând pică).
    const { error } = await admin.from("budget_categories").upsert(rows, { onConflict: "id" });
    if (error) {
      throw new Error(`Nu am putut salva alocările: ${error.message}`);
    }
  }

  return getBudget(month);
}
