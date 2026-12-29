"use server";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  examDeadline,
  FINAL_EXAM_QUESTION_COUNT,
  selectExamItems,
  summarizeByLevel,
} from "@/lib/final-exam";
import { selectTestItems } from "@/lib/level-test";
import { createAttempt, finishAttempt, saveAnswer } from "./attempts";
import { buildReview, type AttemptReviewItem } from "./attempt-review";
import { getExamOverview } from "./exam";
import { getExamStopReason } from "./exam-limits";

export type ExamEndReason = "completed" | "timeout" | "max_mistakes";

/** Întrebare trimisă în browser în timpul examenului: FĂRĂ răspunsurile corecte și explicație. */
export type ExamQuestion = {
  id: number;
  level_id: number;
  question_text: string;
  options: string[];
};

export type ExamSession =
  | {
      finished: false;
      attemptId: number;
      questions: ExamQuestion[];
      /** Întrebările la care s-a răspuns deja (la reluarea după reîncărcarea paginii). */
      answeredQuestionIds: number[];
      /** Termenul limită (ISO) și timpul rămas, calculate de server. */
      deadline: string;
      remainingSeconds: number;
    }
  | { finished: true; attemptId: number; reason: ExamEndReason };

export type SaveExamAnswerResult = { finished: false } | { finished: true; reason: ExamEndReason };

export type FinalExamResult = {
  score: number;
  total: number;
  passed: boolean;
  reason: ExamEndReason;
  levels: { levelId: number; levelName: string; score: number; total: number }[];
  review: AttemptReviewItem[];
};

export type FinalReport = {
  name: string;
  /** Data promovării examenului (ISO). */
  passedAt: string;
  /** Cel mai bun scor la fiecare test de nivel. */
  levelTests: { levelId: number; levelName: string; score: number; total: number }[];
  finalExam: { score: number; total: number };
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

/** Citește examenul cu clientul de sesiune: RLS garantează că e al userului. */
async function getOwnExam(attemptId: number) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("quiz_attempts")
    .select("type, started_at, finished_at, ended_reason, score, total_questions, passed")
    .eq("id", attemptId)
    .single();

  if (error || !data) {
    throw new Error("Încercarea nu există sau nu îți aparține.");
  }
  if (data.type !== "final_exam") {
    throw new Error("Încercarea nu este un examen final.");
  }
  return data;
}

/**
 * Încheie examenul, dacă nu e deja încheiat. Motivul îl stabilește `finishAttempt`.
 * Dacă o altă cerere l-a încheiat între timp, folosim rezultatul ei.
 */
async function closeExam(attemptId: number) {
  let exam = await getOwnExam(attemptId);
  if (!exam.finished_at) {
    let failure: unknown = null;
    try {
      await finishAttempt(attemptId, "completed");
    } catch (error) {
      failure = error;
    }
    exam = await getOwnExam(attemptId);
    if (!exam.finished_at) {
      throw failure ?? new Error("Nu am putut încheia examenul.");
    }
  }
  return {
    score: exam.score as number,
    total: exam.total_questions as number,
    passed: exam.passed === true,
    reason: exam.ended_reason as ExamEndReason,
  };
}

/** Datele trimise în browser pentru un examen deschis. */
function toSession(
  attemptId: number,
  startedAt: string,
  questions: ExamQuestion[],
  answeredQuestionIds: number[],
): ExamSession {
  const deadline = examDeadline(startedAt);
  return {
    finished: false,
    attemptId,
    questions,
    answeredQuestionIds,
    deadline: deadline.toISOString(),
    remainingSeconds: Math.max(0, Math.ceil((deadline.getTime() - Date.now()) / 1000)),
  };
}

/** Examenul deschis al userului, dacă există: îl reia sau, dacă limita a fost atinsă, îl încheie. */
async function resumeOpenExam(userId: string): Promise<ExamSession | null> {
  const supabase = await createClient();
  const { data: open, error } = await supabase
    .from("quiz_attempts")
    .select("id, started_at, question_ids")
    .eq("user_id", userId)
    .eq("type", "final_exam")
    .is("finished_at", null)
    .not("question_ids", "is", null)
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error(`Nu am putut verifica examenul în curs: ${error.message}`);
  }
  if (!open) {
    return null;
  }

  const attemptId = open.id as number;
  const startedAt = open.started_at as string;
  if (await getExamStopReason(attemptId, startedAt)) {
    const { reason } = await closeExam(attemptId);
    return { finished: true, attemptId, reason };
  }

  const questionIds = open.question_ids as number[];
  const admin = createAdminClient();
  const [questions, answers] = await Promise.all([
    supabase
      .from("questions_public")
      .select("id, level_id, question_text, options")
      .in("id", questionIds),
    // RLS ascunde răspunsurile până la final. Trimitem doar id-urile, fără corectitudine.
    admin.from("attempt_answers").select("question_id").eq("attempt_id", attemptId),
  ]);
  const loadError = questions.error ?? answers.error;
  if (loadError) {
    throw new Error(`Nu am putut relua examenul: ${loadError.message}`);
  }

  const byId = new Map(
    ((questions.data ?? []) as ExamQuestion[]).map((question) => [question.id, question]),
  );
  return toSession(
    attemptId,
    startedAt,
    questionIds.flatMap((id) => byId.get(id) ?? []),
    (answers.data ?? []).map((answer) => answer.question_id as number),
  );
}

/**
 * Pornește examenul final: 20 de întrebări, câte 5 aleatorii din fiecare nivel.
 * Deblocarea (toate testele de nivel trecute) o verifică `createAttempt`.
 *
 * Dacă există deja un examen deschis, îl reia cu aceleași întrebări și același termen
 * (reîncărcarea paginii nu resetează cronometrul). Dacă acela a expirat între timp, îl
 * încheie și întoarce `finished: true`; următorul apel pornește un examen nou.
 */
export async function startFinalExam(): Promise<ExamSession> {
  const userId = await requireUserId();
  const open = await resumeOpenExam(userId);
  if (open) {
    return open;
  }

  const supabase = await createClient();
  const [levels, pool] = await Promise.all([
    supabase.from("levels").select("id").order("position"),
    supabase.from("questions_public").select("id, level_id, question_text, options"),
  ]);
  const loadError = levels.error ?? pool.error;
  if (loadError) {
    throw new Error(`Nu am putut încărca întrebările: ${loadError.message}`);
  }
  const questions = selectExamItems(
    (pool.data ?? []) as ExamQuestion[],
    (levels.data ?? []).map((level) => level.id as number),
    (items, count) => selectTestItems(items, [], count),
  );

  const { id: attemptId } = await createAttempt("final_exam");

  // Setul servit: `saveAnswer` respinge răspunsurile la întrebări din afara lui.
  const admin = createAdminClient();
  const { data: attempt, error } = await admin
    .from("quiz_attempts")
    .update({ question_ids: questions.map((question) => question.id) })
    .eq("id", attemptId)
    .select("started_at")
    .single();
  if (error || !attempt) {
    throw new Error(`Nu am putut salva întrebările examenului: ${error?.message ?? ""}`);
  }

  return toSession(attemptId, attempt.started_at as string, questions, []);
}

/**
 * Salvează un răspuns la examen. Nu spune nimic despre corectitudine: dacă a expirat timpul
 * sau a fost a 3-a greșeală, încheie examenul și întoarce doar motivul.
 */
export async function saveExamAnswer(
  attemptId: number,
  questionId: number,
  selected: number[],
): Promise<SaveExamAnswerResult> {
  await requireUserId();
  const exam = await getOwnExam(attemptId);
  const startedAt = exam.started_at as string;

  // Deja încheiat sau limita atinsă înainte de acest răspuns: răspunsul nu se mai salvează.
  if (exam.finished_at || (await getExamStopReason(attemptId, startedAt))) {
    const { reason } = await closeExam(attemptId);
    return { finished: true, reason };
  }

  await saveAnswer(attemptId, questionId, selected);

  if (await getExamStopReason(attemptId, startedAt)) {
    const { reason } = await closeExam(attemptId);
    return { finished: true, reason };
  }
  return { finished: false };
}

/**
 * Încheie examenul și întoarce scorul, motivul, rezumatul pe niveluri și explicațiile.
 * Se poate apela și după ce serverul a oprit examenul, sau din nou: întoarce rezultatul salvat.
 */
export async function finishFinalExam(attemptId: number): Promise<FinalExamResult> {
  await requireUserId();
  const result = await closeExam(attemptId);

  const supabase = await createClient();
  const [review, levels] = await Promise.all([
    buildReview(attemptId),
    supabase.from("levels").select("id, title").order("position"),
  ]);
  if (levels.error) {
    throw new Error(`Nu am putut încărca nivelurile: ${levels.error.message}`);
  }

  return {
    ...result,
    levels: summarizeByLevel((levels.data ?? []) as { id: number; title: string }[], review),
    review,
  };
}

/**
 * Datele pentru raportul final și certificat, sau null dacă examenul nu e promovat.
 * Data și scorul examenului sunt ale primei promovări.
 */
export async function getFinalReport(): Promise<FinalReport | null> {
  const userId = await requireUserId();
  const supabase = await createClient();

  const { data: exam, error } = await supabase
    .from("quiz_attempts")
    .select("score, total_questions, finished_at")
    .eq("user_id", userId)
    .eq("type", "final_exam")
    .eq("passed", true)
    .not("finished_at", "is", null)
    .order("finished_at")
    .limit(1)
    .maybeSingle();
  if (error) {
    throw new Error(`Nu am putut încărca examenul: ${error.message}`);
  }
  if (!exam) {
    return null;
  }

  const [profile, overview] = await Promise.all([
    supabase.from("profiles").select("username").eq("id", userId).single(),
    getExamOverview(),
  ]);
  if (profile.error) {
    throw new Error(`Nu am putut încărca profilul: ${profile.error.message}`);
  }

  return {
    name: profile.data.username as string,
    passedAt: exam.finished_at as string,
    levelTests: overview.levelTests.map((test) => ({
      levelId: test.levelId,
      levelName: test.levelName,
      score: test.bestScore ?? 0,
      total: test.bestTotal ?? 0,
    })),
    finalExam: {
      score: exam.score as number,
      total: (exam.total_questions as number) || FINAL_EXAM_QUESTION_COUNT,
    },
  };
}
