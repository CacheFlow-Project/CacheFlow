// Limitele examenului final, verificate pe server (#90).
// Fișierul NU are "use server": funcția de aici nu poate fi apelată din browser. Altfel
// userul ar putea afla în timpul examenului câte greșeli are.
import { createAdminClient } from "@/lib/supabase/admin";
import { examStopReason } from "@/lib/final-exam";

/** De ce trebuie oprit examenul acum (timp sau greșeli), sau null dacă poate continua. */
export async function getExamStopReason(attemptId: number, startedAt: string) {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("attempt_answers")
    .select("is_correct")
    .eq("attempt_id", attemptId);
  if (error) {
    throw new Error(`Nu am putut verifica examenul: ${error.message}`);
  }
  const answers = data ?? [];
  return examStopReason({
    startedAt,
    now: new Date(),
    answered: answers.length,
    mistakes: answers.filter((answer) => !answer.is_correct).length,
  });
}
