"use server";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isExactMatch } from "@/lib/questions";
import { groupByLevel, visibleMistakeIds, type LevelGroup } from "@/lib/wrong-questions";

/** Întrebare din listă, FĂRĂ răspunsurile corecte și fără explicație. */
export type WrongQuestion = {
  id: number;
  levelId: number;
  question_text: string;
  options: string[];
};

export type WrongQuestionsGroup = LevelGroup<WrongQuestion>;

export type WrongQuestionsCount = {
  total: number;
  /** Doar nivelurile care au greșeli nerezolvate. */
  byLevel: { levelId: number; levelName: string; count: number }[];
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

/** Id-urile întrebărilor greșite, nerezolvate, pe care userul are voie să le vadă acum. */
async function getVisibleIds(userId: string, questionId?: number): Promise<number[]> {
  const supabase = await createClient();
  let query = supabase
    .from("wrong_answers")
    .select("question_id, quiz_attempts!inner(type, finished_at)")
    .eq("user_id", userId)
    .is("resolved_at", null);
  if (questionId !== undefined) {
    query = query.eq("question_id", questionId);
  }

  const { data, error } = await query;
  if (error) {
    throw new Error(`Nu am putut încărca greșelile: ${error.message}`);
  }

  // Relația e „many-to-one”, deci PostgREST întoarce un obiect, nu o listă.
  const rows = (data ?? []) as unknown as {
    question_id: number;
    quiz_attempts: { type: string; finished_at: string | null };
  }[];
  return visibleMistakeIds(
    rows.map((row) => ({
      questionId: row.question_id,
      attemptType: row.quiz_attempts.type,
      attemptFinished: row.quiz_attempts.finished_at !== null,
    })),
  );
}

/**
 * Întrebările greșite și nerezolvate, grupate pe nivel (toate sau doar dintr-un nivel).
 * Textele vin din `questions_public`, deci fără răspunsurile corecte.
 */
export async function getWrongQuestions(levelId?: number): Promise<WrongQuestionsGroup[]> {
  const userId = await requireUserId();
  const ids = await getVisibleIds(userId);
  if (ids.length === 0) {
    return [];
  }

  const supabase = await createClient();
  let questionsQuery = supabase
    .from("questions_public")
    .select("id, level_id, question_text, options")
    .in("id", ids)
    .order("id");
  if (levelId !== undefined) {
    questionsQuery = questionsQuery.eq("level_id", levelId);
  }

  const [levels, questions] = await Promise.all([
    supabase.from("levels").select("id, title").order("position"),
    questionsQuery,
  ]);
  const error = levels.error ?? questions.error;
  if (error) {
    throw new Error(`Nu am putut încărca întrebările greșite: ${error.message}`);
  }

  return groupByLevel(
    (levels.data ?? []) as { id: number; title: string }[],
    (questions.data ?? []).map((question) => ({
      id: question.id as number,
      levelId: question.level_id as number,
      question_text: question.question_text as string,
      options: question.options as string[],
    })),
  );
}

/** Câte greșeli nerezolvate are userul, în total și pe nivel (pentru Acasă și Examen). */
export async function countWrongQuestions(): Promise<WrongQuestionsCount> {
  const groups = await getWrongQuestions();
  return {
    total: groups.reduce((sum, group) => sum + group.count, 0),
    byLevel: groups.map(({ levelId, levelName, count }) => ({ levelId, levelName, count })),
  };
}

/**
 * Verifică răspunsul la o întrebare din lista de greșeli, cu feedback imediat, ca la
 * exersare. Corect ⇒ greșeala e rezolvată și iese din listă; greșit ⇒ rămâne.
 *
 * Întrebarea trebuie să fie în lista vizibilă a userului: altfel funcția ar da răspunsul
 * corect la orice întrebare, inclusiv la una greșită într-un test încă neîncheiat.
 */
export async function checkWrongAnswer(questionId: number, selected: number[]) {
  const userId = await requireUserId();
  const visible = await getVisibleIds(userId, questionId);
  if (visible.length === 0) {
    throw new Error("Întrebarea nu este în lista ta de greșeli.");
  }

  // Cheia de răspuns se citește doar pe server (admin ocolește RLS pe `questions`).
  const admin = createAdminClient();
  const { data: question, error } = await admin
    .from("questions")
    .select("correct_answers, explanation")
    .eq("id", questionId)
    .single();
  if (error || !question) {
    throw new Error("Întrebarea nu există.");
  }

  const correctAnswers = (question.correct_answers as number[]) ?? [];
  const isCorrect = isExactMatch([...new Set(selected)], correctAnswers);

  if (isCorrect) {
    const { error: resolveError } = await admin
      .from("wrong_answers")
      .update({ resolved_at: new Date().toISOString() })
      .eq("user_id", userId)
      .eq("question_id", questionId)
      .is("resolved_at", null);
    if (resolveError) {
      throw new Error(`Nu am putut marca întrebarea ca rezolvată: ${resolveError.message}`);
    }
  }

  return {
    isCorrect,
    correctAnswers,
    explanation: (question.explanation as string | null) ?? null,
  };
}
