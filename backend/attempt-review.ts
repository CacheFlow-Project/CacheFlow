// Review-ul unei încercări încheiate, comun testului de nivel (#86) și examenului final (#90).
// Fișierul NU are "use server": `buildReview` citește răspunsurile corecte și nu verifică
// proprietarul, deci nu trebuie să poată fi apelată din browser.
import { createAdminClient } from "@/lib/supabase/admin";

/** O întrebare din review-ul de la final: aici e permis să ajungă corectitudinea + explicația. */
export type AttemptReviewItem = {
  questionId: number;
  levelId: number;
  questionText: string;
  options: string[];
  selected: number[];
  correctAnswers: number[];
  isCorrect: boolean;
  explanation: string | null;
};

/**
 * Review-ul de la final: TOATE întrebările servite (setul de pe încercare),
 * îmbinate cu răspunsurile date — întrebările fără răspuns apar cu `selected: []` și
 * `isCorrect: false`. Cheia de răspuns și explicația se citesc DOAR pe server (admin)
 * și se întorc abia după încheierea testului.
 *
 * Proprietarul încercării e deja verificat de apelant (`finishLevelTest`,
 * `finishFinalExam`), deci aici citim cu clientul admin.
 */
export async function buildReview(attemptId: number): Promise<AttemptReviewItem[]> {
  const admin = createAdminClient();

  // Setul servit, ca review-ul să acopere toate întrebările, nu doar cele răspunse.
  const { data: attempt, error: attemptError } = await admin
    .from("quiz_attempts")
    .select("question_ids")
    .eq("id", attemptId)
    .single();

  if (attemptError || !attempt) {
    throw new Error("Încercarea nu există.");
  }
  const servedIds = (attempt.question_ids as number[] | null) ?? [];
  if (servedIds.length === 0) {
    return [];
  }

  // Răspunsurile date (pot fi mai puține decât setul servit).
  const { data: answers, error: answersError } = await admin
    .from("attempt_answers")
    .select("question_id, selected, is_correct")
    .eq("attempt_id", attemptId);

  if (answersError) {
    throw new Error(`Nu am putut încărca răspunsurile: ${answersError.message}`);
  }
  const answerById = new Map((answers ?? []).map((row) => [row.question_id as number, row]));

  // Cheia de răspuns + explicația: doar pe server (admin ocolește RLS pe `questions`).
  const { data: questions, error: questionsError } = await admin
    .from("questions")
    .select("id, level_id, question_text, options, correct_answers, explanation")
    .in("id", servedIds);

  if (questionsError) {
    throw new Error(`Nu am putut încărca întrebările: ${questionsError.message}`);
  }
  const questionById = new Map(
    (questions ?? []).map((question) => [question.id as number, question]),
  );

  // Ordinea servită; întrebările fără răspuns apar cu selected:[] și isCorrect:false.
  return servedIds.map((questionId) => {
    const question = questionById.get(questionId);
    const answer = answerById.get(questionId);
    return {
      questionId,
      levelId: question?.level_id as number,
      questionText: (question?.question_text as string) ?? "",
      options: (question?.options as string[]) ?? [],
      selected: (answer?.selected as number[] | undefined) ?? [],
      correctAnswers: (question?.correct_answers as number[]) ?? [],
      isCorrect: (answer?.is_correct as boolean | undefined) ?? false,
      explanation: (question?.explanation as string | null) ?? null,
    };
  });
}
