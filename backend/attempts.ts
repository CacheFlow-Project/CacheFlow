"use server";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isExactMatch } from "@/lib/questions";
import { getExamOverview } from "./exam";

type AttemptType = "practice" | "level_test" | "final_exam";
type EndedReason = "completed" | "timeout" | "max_mistakes";

const PASS_RATIO = 0.9;

// Numărul de întrebări pe test (regulă de produs), folosit ca TOTAL la calculul
// scorului — ca promovarea să nu poată fi obținută răspunzând la o singură întrebare.
// level_test: 10 întrebări, minimum 9/10 (AGENTS.md §7).
// final_exam: 20 întrebări (fluxul PO) — de confirmat cu PO-ul, nu e în AGENTS.md.
const TEST_QUESTION_COUNT: Record<"level_test" | "final_exam", number> = {
  level_test: 10,
  final_exam: 20,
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
 * Salvează răspunsul la o întrebare dintr-o încercare și dacă e corect
 * (evaluat pe server).
 *
 * - La `practice` întoarce feedback imediat: corect/greșit + răspunsurile corecte
 *   + explicația.
 * - La `level_test` / `final_exam` NU întoarce nimic despre corectitudine
 *   (feedbackul apare abia la `finishAttempt`).
 */
export async function saveAnswer(attemptId: number, questionId: number, selected: number[]) {
  const userId = await requireUserId();
  const supabase = await createClient();

  // 1. Încercarea trebuie să fie a userului (RLS) și NEîncheiată.
  const { data: attempt, error: attemptError } = await supabase
    .from("quiz_attempts")
    .select("id, type, level_id, finished_at, question_ids")
    .eq("id", attemptId)
    .single();

  if (attemptError || !attempt) {
    throw new Error("Încercarea nu există sau nu îți aparține.");
  }
  if (attempt.finished_at) {
    throw new Error("Încercarea este deja încheiată.");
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
    return answerAlreadySaved(
      attemptId,
      questionId,
      attempt.type as AttemptType,
      correct,
      question,
    );
  }
  if (answerError?.code === "P0001") {
    throw new Error("Încercarea este deja încheiată.");
  }
  if (answerError) {
    throw new Error(`Nu am putut salva răspunsul: ${answerError.message}`);
  }

  // 4. Dacă e greșit, îl adăugăm în „Întrebările mele greșite". Fără verificare înainte:
  //    indexul unic parțial (user_id + question_id nerezolvat) e garda, iar `23505`
  //    înseamnă că greșeala e deja în listă (inclusiv la două răspunsuri simultane).
  if (!isCorrect) {
    const { error: wrongError } = await admin.from("wrong_answers").insert({
      user_id: userId,
      attempt_id: attemptId,
      question_id: questionId,
      given_answer: JSON.stringify(uniqueSelected),
    });
    if (wrongError && wrongError.code !== "23505") {
      throw new Error(`Nu am putut salva greșeala: ${wrongError.message}`);
    }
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
 * Răspunsul la această întrebare era deja salvat (#147). Nu se schimbă nimic.
 * - La exersare întoarcem același feedback ca la primul răspuns (corectitudinea lui).
 * - La test / examen respingem cererea, fără să spunem ceva despre corectitudine.
 */
async function answerAlreadySaved(
  attemptId: number,
  questionId: number,
  type: AttemptType,
  correct: number[],
  question: { explanation: unknown },
) {
  if (type !== "practice") {
    throw new Error("Ai răspuns deja la această întrebare.");
  }

  const admin = createAdminClient();
  const { data: first, error } = await admin
    .from("attempt_answers")
    .select("is_correct")
    .eq("attempt_id", attemptId)
    .eq("question_id", questionId)
    .single();

  if (error || !first) {
    throw new Error("Nu am putut citi răspunsul salvat.");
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
    .select("id, type, finished_at, question_ids")
    .eq("id", attemptId)
    .single();

  if (attemptError || !attempt) {
    throw new Error("Încercarea nu există sau nu îți aparține.");
  }
  if (attempt.finished_at) {
    throw new Error("Încercarea este deja încheiată.");
  }

  // 1. Încheiem întâi încercarea, atomic (#147): doar un apel trece de `finished_at is null`.
  //    Din acest moment triggerul din baza de date respinge orice răspuns nou, iar un răspuns
  //    salvat în paralel e fie deja scris (și numărat mai jos), fie respins.
  const { data: closed, error: closeError } = await admin
    .from("quiz_attempts")
    .update({ finished_at: new Date().toISOString(), ended_reason: reason })
    .eq("id", attemptId)
    .eq("user_id", userId)
    .is("finished_at", null)
    .select("id");

  if (closeError) {
    throw new Error(`Nu am putut încheia încercarea: ${closeError.message}`);
  }
  if (!closed || closed.length === 0) {
    throw new Error("Încercarea este deja încheiată.");
  }

  // 2. Răspunsurile se citesc cu `admin` (RLS nu expune `is_correct` în timpul testului).
  //    Scorul se calculează doar pe server (AGENTS.md §7).
  const { data: answers, error: answersError } = await admin
    .from("attempt_answers")
    .select("question_id, is_correct")
    .eq("attempt_id", attemptId);

  if (answersError) {
    throw new Error(`Nu am putut calcula scorul: ${answersError.message}`);
  }

  // Testul de nivel / examenul TREBUIE să aibă setul fixat la pornire. Fără el, o încercare
  // creată printr-un apel direct `createAttempt("level_test")` (care ocolește `startLevelTest`)
  // nu poate fi încheiată — altfel userul ar trece testul răspunzând la întrebări știute.
  const servedIds = (attempt.question_ids as number[] | null) ?? null;
  if (attempt.type === "level_test" || attempt.type === "final_exam") {
    if (!servedIds || servedIds.length === 0) {
      throw new Error("Testul nu poate fi încheiat fără set de întrebări.");
    }
  }

  // La test/examen numărăm DOAR răspunsurile la cele servite (`question_ids`), ca scorul să
  // nu poată fi umflat cu răspunsuri la alte întrebări ale nivelului (ex. un 12/10).
  const counted =
    servedIds && servedIds.length > 0
      ? answers.filter((a) => servedIds.includes(a.question_id as number))
      : answers;

  const score = counted.filter((a) => a.is_correct).length;

  // Totalul este dimensiunea testului (nu doar câte întrebări s-a răspuns),
  // ca scorul să nu poată fi trecut răspunzând la o singură întrebare.
  let total: number;
  let passed: boolean | null;
  if (attempt.type === "level_test" || attempt.type === "final_exam") {
    const testType: "level_test" | "final_exam" = attempt.type;
    total = TEST_QUESTION_COUNT[testType];
    passed = reason === "completed" && score >= Math.ceil(PASS_RATIO * total);
  } else {
    // Exersarea nu are prag de promovare.
    total = answers.length;
    passed = null;
  }

  // 3. Scrierea scorului se face prin service_role (score/passed nu trebuie scrise din browser).
  const { error: updateError } = await admin
    .from("quiz_attempts")
    .update({ score, total_questions: total, passed })
    .eq("id", attemptId)
    .eq("user_id", userId);

  if (updateError) {
    throw new Error(`Nu am putut salva scorul: ${updateError.message}`);
  }

  return { score, total, passed };
}
