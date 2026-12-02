"use server";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createAttempt, saveAnswer, finishAttempt } from "./attempts";
import { getStudyTree } from "./levels";
import { selectTestItems, LEVEL_TEST_QUESTION_COUNT } from "@/lib/level-test";

/** Întrebare trimisă în browser în timpul testului: FĂRĂ răspunsurile corecte și explicația. */
type PublicQuestion = {
  id: number;
  question_text: string;
  options: string[];
};

/** O întrebare din review-ul de la final: aici e permis să ajungă corectitudinea + explicația. */
export type LevelTestReviewItem = {
  questionId: number;
  questionText: string;
  options: string[];
  selected: number[];
  correctAnswers: number[];
  isCorrect: boolean;
  explanation: string | null;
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

/**
 * Întrebările din ultima încercare TERMINATĂ a testului acestui nivel, ca să le
 * evităm pe cât posibil la o nouă încercare. Citire pe server (admin), fiindcă ne
 * trebuie încercarea userului indiferent de RLS.
 */
async function getPreviousQuestionIds(userId: string, levelId: number): Promise<number[]> {
  const admin = createAdminClient();

  const { data: lastAttempt, error } = await admin
    .from("quiz_attempts")
    .select("id")
    .eq("user_id", userId)
    .eq("type", "level_test")
    .eq("level_id", levelId)
    .not("finished_at", "is", null)
    .order("finished_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error(`Nu am putut verifica încercarea anterioară: ${error.message}`);
  }
  if (!lastAttempt) {
    return [];
  }

  const { data: answers, error: answersError } = await admin
    .from("attempt_answers")
    .select("question_id")
    .eq("attempt_id", lastAttempt.id);

  if (answersError) {
    throw new Error(`Nu am putut citi întrebările anterioare: ${answersError.message}`);
  }
  return (answers ?? []).map((row) => row.question_id as number);
}

/**
 * Pornește testul de nivel: verifică faptul că nivelul e studiat, creează o
 * încercare `level_test` și întoarce 10 întrebări aleatorii din banca nivelului
 * (fără răspunsurile corecte), evitând pe cât posibil întrebările din încercarea
 * anterioară. O nouă încercare după un eșec primește astfel alte întrebări.
 */
export async function startLevelTest(levelId: number) {
  const userId = await requireUserId();

  // 1. Nivelul trebuie să fie studiat (verificat pe server, nu din browser).
  const levels = await getStudyTree();
  const level = levels.find((item) => item.id === levelId);
  if (!level) {
    throw new Error("Nivelul nu există.");
  }
  if (level.state !== "studied") {
    throw new Error(`Testul se deblochează după ce studiezi nivelul „${level.name}”.`);
  }

  // 2. Banca de întrebări a nivelului, fără răspunsurile corecte (view securizat).
  const supabase = await createClient();
  const { data: pool, error } = await supabase
    .from("questions_public")
    .select("id, question_text, options")
    .eq("level_id", levelId);

  if (error) {
    throw new Error(`Nu am putut încărca întrebările: ${error.message}`);
  }

  const questionPool = (pool ?? []) as PublicQuestion[];
  if (questionPool.length < LEVEL_TEST_QUESTION_COUNT) {
    throw new Error(
      `Nivelul nu are suficiente întrebări pentru test (sunt necesare ${LEVEL_TEST_QUESTION_COUNT}).`,
    );
  }

  // 3. Întrebările încercării anterioare, ca să le evităm pe cât posibil.
  const previousIds = await getPreviousQuestionIds(userId, levelId);

  // 4. Creăm încercarea și alegem 10 întrebări (preferând pe cele noi).
  const { id: attemptId } = await createAttempt("level_test", levelId);
  const questions = selectTestItems(questionPool, previousIds, LEVEL_TEST_QUESTION_COUNT);

  return { attemptId, questions };
}

/**
 * Salvează un răspuns la o întrebare din test. Reutilizează `saveAnswer`, care la
 * `level_test` NU întoarce nimic despre corectitudine (feedbackul apare abia la
 * `finishLevelTest`). Răspunsul e evaluat și salvat pe server.
 */
export async function saveTestAnswer(attemptId: number, questionId: number, selected: number[]) {
  return saveAnswer(attemptId, questionId, selected);
}

/**
 * Răspunsurile încercării, îmbinate cu întrebările, pentru review-ul de la final.
 * Cheia de răspuns și explicația se citesc DOAR pe server (admin) și se întorc
 * abia după încheierea testului.
 */
async function buildReview(attemptId: number): Promise<LevelTestReviewItem[]> {
  const supabase = await createClient();

  // Răspunsurile proprii (RLS garantează că sunt ale userului).
  const { data: answers, error } = await supabase
    .from("attempt_answers")
    .select("question_id, selected, is_correct, answered_at")
    .eq("attempt_id", attemptId)
    .order("answered_at", { ascending: true });

  if (error) {
    throw new Error(`Nu am putut încărca răspunsurile: ${error.message}`);
  }
  const rows = answers ?? [];
  if (rows.length === 0) {
    return [];
  }

  // Cheia de răspuns + explicația: doar pe server (admin ocolește RLS pe `questions`).
  const admin = createAdminClient();
  const questionIds = rows.map((row) => row.question_id as number);
  const { data: questions, error: questionsError } = await admin
    .from("questions")
    .select("id, question_text, options, correct_answers, explanation")
    .in("id", questionIds);

  if (questionsError) {
    throw new Error(`Nu am putut încărca întrebările: ${questionsError.message}`);
  }

  const byId = new Map((questions ?? []).map((question) => [question.id as number, question]));

  return rows.map((row) => {
    const question = byId.get(row.question_id as number);
    return {
      questionId: row.question_id as number,
      questionText: (question?.question_text as string) ?? "",
      options: (question?.options as string[]) ?? [],
      selected: (row.selected as number[]) ?? [],
      correctAnswers: (question?.correct_answers as number[]) ?? [],
      isCorrect: row.is_correct as boolean,
      explanation: (question?.explanation as string | null) ?? null,
    };
  });
}

/**
 * Încheie testul de nivel: calculează scorul și `passed` (scor ≥ 9 din 10, prag
 * aplicat pe server) prin `finishAttempt`, apoi întoarce review-ul cu răspunsurile
 * corecte și explicațiile — abia acum e permis ca acestea să ajungă în browser.
 */
export async function finishLevelTest(attemptId: number) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    throw new Error("Neautentificat.");
  }

  // Citim încercarea cu clientul de sesiune (RLS verifică proprietarul).
  const { data: attempt, error: attemptError } = await supabase
    .from("quiz_attempts")
    .select("type")
    .eq("id", attemptId)
    .single();

  if (attemptError || !attempt) {
    throw new Error("Încercarea nu există sau nu îți aparține.");
  }
  if (attempt.type !== "level_test") {
    throw new Error("Încercarea nu este un test de nivel.");
  }

  const result = await finishAttempt(attemptId, "completed");
  const review = await buildReview(attemptId);

  return { ...result, review };
}
