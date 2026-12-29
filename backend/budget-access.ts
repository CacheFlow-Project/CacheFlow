// Verificările de acces comune pentru buget (#93) și cheltuieli (#95).
// Fișierul NU are "use server": funcțiile de aici folosesc service_role și primesc `userId`
// ca parametru, deci nu trebuie să poată fi apelate din browser.
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isValidMonth, monthToFirstDay } from "@/lib/budget-month";

/** Întoarce id-ul utilizatorului din sesiune. Niciodată din parametri de browser. */
export async function requireUserId(): Promise<string> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    throw new Error("Neautentificat.");
  }
  return data.user.id;
}

/** Validează formatul lunii; aruncă un mesaj clar în română dacă e greșit. */
export function requireMonth(month: string): void {
  if (!isValidMonth(month)) {
    throw new Error("Luna nu este validă (format AAAA-LL).");
  }
}

/** Id-ul bugetului propriu pentru luna dată, sau null dacă nu există. Citire pe server. */
export async function getOwnedBudgetId(userId: string, month: string): Promise<string | null> {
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
  return data ? String(data.id) : null;
}

/**
 * Verifică pe server că o categorie aparține bugetului utilizatorului și întoarce
 * bugetul (id + lună „AAAA-LL"). `categoryId` vine din browser, deci îl validăm —
 * service_role ocolește RLS, așa că proprietatea o verificăm explicit.
 */
export async function requireOwnedCategory(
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
  return { budgetId: String(category.budget_id), month: String(budget.month).slice(0, 7) };
}
