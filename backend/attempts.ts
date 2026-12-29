"use server";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isExactMatch } from "@/lib/questions";
import { FINAL_EXAM_QUESTION_COUNT } from "@/lib/final-exam";
import { getExamOverview } from "./exam";
import { getExamStopReason } from "./exam-limits";

type AttemptType = "practice" | "level_test" | "final_exam";
type EndedReason = "completed" | "timeout" | "max_mistakes";

const PASS_RATIO = 0.9;

// Numărul de întrebări pe test (regulă de produs), folosit ca TOTAL la calculul
// scorului — ca promovarea să nu poată fi obținută răspunzând la o singură întrebare.
// level_test: 10 întrebări, minimum 9/10 (AGENTS.md §7).
// final_exam: 20 întrebări, minimum 18/20 (decizia PO de la #26).
const TEST_QUESTION_COUNT: Record<"level_test" | "final_exam", number> = {
  level_test: 10,
  final_exam: FINAL_EXAM_QUESTION_COUNT,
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
 * Creează o încercare nouă (exersare / test de nivel / examen final).
 * La examenul final `level_id` este null.
 */
export async function createAttempt(type: AttemptType, levelId?: number) {
  const userId = await requireUserId();

  // Verificare de deblocare PE SERVER. `createAttempt` este Server Action apelabilă
  // direct din browser, deci garda nu poate sta doar în `startLevelTest` / fluxul de
  // examen: altfel un apel direct ar crea o încercare pe un nivel blocat, care apoi ar
  // putea apărea „trecută" în Examen și pe Acasă. Regulile (story #63): testul unui
  // nivel se deblochează după ce nivelul e studiat; examenul final, după ce toate
  // testele de nivel sunt trecute. Sursa unică a acestor reguli este `getExamOverview`.
  if (type === "level_test" || type === "final_exam") {
    const { levelTests, finalExam } = await getExamOverview();
    if (type === "level_test") {
      const test = levelTests.find((item) => item.levelId === levelId);
      if (!test) {
        throw new Error("Nivelul nu există.");
      }
      if (test.state === "locked") {
        throw new Error(test.lockedReason ?? "Testul acestui nivel este blocat.");
      }
    } else if (finalExam.state === "locked") {
      throw new Error(finalExam.lockedReason ?? "Examenul final este blocat.");
    }
  }

  // Scrierile în tabelele de rezultate se fac doar de pe server (service_role),
  // ca userul să nu poată insera/modifica direct din browser. user_id vine din sesiune.
  const admin = createAdminClient();

  const { data, error } = await admin
    .from("quiz_attempts")
    .insert({
      user_id: userId,
      type,
      level_id: type === "final_exam" ? null : (levelId ?? null),
    })
    .select("id")
    .single();

  if (error) {
    throw new Error(`Nu am putut crea încercarea: ${error.message}`);
  }
  return { id: data.id as number };
}

/**
 * Rezultatul lui `saveAnswer`. Tipul e scris explicit, ca ecranele să poată citi
 * `correctAnswers` / `explanation` după ce verifică dacă există (la test/examen lipsesc).
 */
type SaveAnswerResult =
  | { isCorrect: boolean; correctAnswers: number[]; explanation: string | null; saved?: undefined }
  | { saved: true; isCorrect?: undefined; correctAnswers?: undefined; explanation?: undefined };

/**
 * Salvează răspunsul la o întrebare dintr-o încercare și dacă e corect
 * (evaluat pe server).
 *
 * - La `practice` întoarce feedback imediat: corect/greșit + răspunsurile corecte
 *   + explicația.
 * - La `level_test` / `final_exam` NU întoarce nimic despre corectitudine
 *   (feedbackul apare abia la `finishAttempt`).
 */
export async function saveAnswer(
  attemptId: number,
  questionId: number,
  selected: number[],
): Promise<SaveAnswerResult> {
  const userId = await requireUserId();
  const supabase = await createClient();

  // 1. Încercarea trebuie să fie a userului (RLS) și NEîncheiată.
  const { data: attempt, error: attemptError } = await supabase
    .from("quiz_attempts")
    .select("id, type, level_id, started_at, finished_at, question_ids")
    .eq("id", attemptId)
    .single();

  if (attemptError || !attempt) {
    throw new Error("Încercarea nu există sau nu îți aparține.");
  }
  if (attempt.finished_at) {
    throw new Error("Încercarea este deja încheiată.");
  }

  // Timpul și limita de greșeli de la examen se verifică AICI, nu doar în `saveExamAnswer`:
  // și funcția asta poate fi apelată direct din browser (#90).
  if (
    attempt.type === "final_exam" &&
    (await getExamStopReason(attemptId, attempt.started_at as string))
  ) {
    throw new Error("Examenul s-a oprit. Nu mai poți trimite răspunsuri.");
  }

  // 2. Citim cheia de răspuns DOAR pe server (admin ocolește RLS pe `questions`).
  const admin = createAdminClient();
  const { data: question, error: questionError } = await admin
    .from("questions")
    .select("level_id, correct_answers, explanation")
    .eq("id", questionId)
    .single();

  if (questionError || !question) {
    throw new Error("Întrebarea nu există.");
  }

  // Întrebarea trebuie să aparțină nivelului încercării. Examenul final
  // (level_id null) acoperă toate nivelurile, deci acolo orice întrebare e validă.
  if (attempt.level_id != null && question.level_id !== attempt.level_id) {
    throw new Error("Întrebarea nu face parte din această încercare.");
  }

  // La test de nivel / examen răspunsul trebuie să facă parte din setul fixat la pornire
  // (`question_ids`). Garda stă AICI, în funcția comună, fiindcă `saveAnswer` e Server
  // Action apelabilă direct din browser: altfel un apel direct `createAttempt("level_test")`
  // ar lăsa încercarea fără set, iar userul ar putea răspunde la întrebări știute de la
  // exersare și trece testul. Deci: fără set => eroare; răspuns în afara setului => eroare.
  const servedIds = (attempt.question_ids as number[] | null) ?? null;
  if (attempt.type === "level_test" || attempt.type === "final_exam") {
    if (!servedIds || servedIds.length === 0) {
      throw new Error("Testul nu are set de întrebări. Pornește testul din nou.");
    }
    if (!servedIds.includes(questionId)) {
      throw new Error("Întrebarea nu face parte din acest test.");
    }
  }

  const correct = (question.correct_answers as number[]) ?? [];
  // Eliminăm duplicatele din selecția clientului înainte de comparație.
  const uniqueSelected = [...new Set(selected)];
  const isCorrect = isExactMatch(uniqueSelected, correct);

  // 3. Salvăm răspunsul prin service_role (is_correct nu trebuie scris din browser).
  //    Proprietatea e deja verificată mai sus prin citirea încercării cu clientul de sesiune.
  //    INSERT, nu upsert (#147): contează doar primul răspuns la fiecare întrebare, deci
  //    un răspuns retrimis nu poate schimba scorul (nici la exersare, nici la test).
  //    Un trigger din baza de date respinge insertul dacă încercarea s-a încheiat între timp.
  const { error: answerError } = await admin.from("attempt_answers").insert({
    attempt_id: attemptId,
    question_id: questionId,
    selected: uniqueSelected,
    is_correct: isCorrect,
  });

  if (answerError?.code === "23505") {
    const first = await answerAlreadySaved(
      attemptId,
      questionId,
      userId,
      attempt.type as AttemptType,
      correct,
      question,
    );
    // Obiect construit aici (nu întors direct), ca tipul rezultatului să rămână același
    // ca la primul răspuns: ecranul de exersare citește `correctAnswers` și `explanation`.
    return {
      isCorrect: first.isCorrect,
      correctAnswers: first.correctAnswers,
      explanation: first.explanation,
    };
  }
  if (answerError?.code === "P0001") {
    throw new Error("Încercarea este deja încheiată.");
  }
  if (answerError) {
    throw new Error(`Nu am putut salva răspunsul: ${answerError.message}`);
  }

  // 4. Dacă e greșit, îl adăugăm în „Întrebările mele greșite".
  if (!isCorrect) {
    await saveWrongAnswer(userId, attemptId, questionId, uniqueSelected);
  }

  // 5. Feedback doar la exersare.
  if (attempt.type === "practice") {
    return {
      isCorrect,
      correctAnswers: correct,
      explanation: (question.explanation as string | null) ?? null,
    };
  }
  return { saved: true as const };
}

/**
 * Adaugă o greșeală în „Întrebările mele greșite". Idempotent: indexul unic parțial
 * (user_id + question_id nerezolvat) e garda, iar `23505` înseamnă că greșeala e deja
 * în listă (inclusiv la două răspunsuri simultane sau la o retrimitere).
 */
async function saveWrongAnswer(
  userId: string,
  attemptId: number,
  questionId: number,
  selected: unknown,
) {
  const admin = createAdminClient();
  const { error } = await admin.from("wrong_answers").insert({
    user_id: userId,
    attempt_id: attemptId,
    question_id: questionId,
    given_answer: JSON.stringify(selected),
  });
  if (error && error.code !== "23505") {
    throw new Error(`Nu am putut salva greșeala: ${error.message}`);
  }
}

/**
 * Răspunsul la această întrebare era deja salvat (#147). Răspunsul nu se schimbă.
 * - Dacă primul răspuns a fost greșit, ne asigurăm că greșeala e în listă: dacă la prima
 *   trimitere salvarea greșelii a eșuat, retrimiterea o repară.
 * - La exersare întoarcem același feedback ca la primul răspuns (corectitudinea lui).
 * - La test / examen respingem cererea, fără să spunem ceva despre corectitudine.
 */
async function answerAlreadySaved(
  attemptId: number,
  questionId: number,
  userId: string,
  type: AttemptType,
  correct: number[],
  question: { explanation: unknown },
) {
  const admin = createAdminClient();
  const { data: first, error } = await admin
    .from("attempt_answers")
    .select("is_correct, selected")
    .eq("attempt_id", attemptId)
    .eq("question_id", questionId)
    .single();

  if (error || !first) {
    throw new Error("Nu am putut citi răspunsul salvat.");
  }

  if (!first.is_correct) {
    await saveWrongAnswer(userId, attemptId, questionId, first.selected);
  }

  if (type !== "practice") {
    throw new Error("Ai răspuns deja la această întrebare.");
  }
  return {
    isCorrect: first.is_correct as boolean,
    correctAnswers: correct,
    explanation: (question.explanation as string | null) ?? null,
  };
}

/**
 * Încheie o încercare: calculează scorul, dacă a trecut (prag 90% la test/examen)
 * și motivul încheierii. O încercare încheiată nu mai poate fi modificată.
 */
export async function finishAttempt(attemptId: number, reason: EndedReason) {
  const userId = await requireUserId();
  const supabase = await createClient();
  const admin = createAdminClient();

  // Citim încercarea cu clientul de sesiune — RLS garantează că e a userului.
  const { data: attempt, error: attemptError } = await supabase
    .from("quiz_attempts")
    .select("id, type, started_at, finished_at")
    .eq("id", attemptId)
    .single();

  if (attemptError || !attempt) {
    throw new Error("Încercarea nu există sau nu îți aparține.");
  }
  if (attempt.finished_at) {
    throw new Error("Încercarea este deja încheiată.");
  }

  // La examen motivul îl stabilește serverul: altfel un apel direct cu "completed" ar
  // putea promova un examen oprit pentru că a expirat timpul (#90).
  const endedReason: EndedReason =
    attempt.type === "final_exam"
      ? ((await getExamStopReason(attemptId, attempt.started_at as string)) ?? "completed")
      : reason;

  // Totalul la test/examen e dimensiunea testului (nu doar câte întrebări s-a răspuns),
  // ca scorul să nu poată fi trecut răspunzând la o singură întrebare.
  let testTotal: number | null = null;
  let passMin: number | null = null;
  if (attempt.type === "level_test" || attempt.type === "final_exam") {
    const testType: "level_test" | "final_exam" = attempt.type;
    testTotal = TEST_QUESTION_COUNT[testType];
    passMin = Math.ceil(PASS_RATIO * testTotal);
  }

  // Încheierea, numărarea răspunsurilor (doar cele din setul servit, la test/examen) și
  // salvarea scorului se fac într-o singură tranzacție (funcția SQL `finish_attempt`, #147).
  // Dacă ceva eșuează, încercarea rămâne neîncheiată și finalizarea se poate relua.
  const { data, error } = await admin
    .rpc("finish_attempt", {
      p_attempt_id: attemptId,
      p_user_id: userId,
      p_reason: endedReason,
      p_test_total: testTotal,
      p_pass_min: passMin,
    })
    .single();

  if (error?.code === "P0001") {
    throw new Error(error.message);
  }
  if (error || !data) {
    throw new Error(`Nu am putut încheia încercarea: ${error?.message ?? "fără rezultat"}`);
  }

  const result = data as {
    attempt_score: number;
    attempt_total: number;
    attempt_passed: boolean | null;
  };
  return {
    score: result.attempt_score,
    total: result.attempt_total,
    passed: result.attempt_passed,
  };
}
