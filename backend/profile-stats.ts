"use server";

import { createClient } from "@/lib/supabase/server";
import { correctRate, levelPercent, type LevelProgress } from "@/lib/profile-stats";
import { getStudyTree } from "./levels";
import { countWrongQuestions } from "./wrong-questions";

export type LevelStats = LevelProgress & {
  levelId: number;
  levelName: string;
  /** Procentul parcurs (0–100). */
  percent: number;
  /** Rata de răspunsuri corecte (0–100), sau null dacă nu există răspunsuri. */
  correctRate: number | null;
  /** Câte întrebări greșite nerezolvate are nivelul. */
  wrongQuestionsCount: number;
};

export type ProfileStats = {
  username: string;
  levels: LevelStats[];
  /** Pe toate nivelurile la un loc. */
  correctRate: number | null;
  wrongQuestionsCount: number;
};

type SessionClient = Awaited<ReturnType<typeof createClient>>;

/**
 * Câte răspunsuri a dat userul la întrebările unui nivel și câte sunt corecte. Numără baza
 * de date, ca limita de rânduri a unei citiri să nu strice rata.
 *
 * Doar încercările încheiate: altfel rata ar arăta în timpul unui test dacă răspunsul a fost
 * corect. Nivelul e cel al întrebării, ca să intre și răspunsurile de la examenul final.
 */
async function countAnswers(supabase: SessionClient, userId: string, questionIds: number[]) {
  const finishedAnswers = () =>
    supabase
      .from("attempt_answers")
      .select("id, quiz_attempts!inner(user_id, finished_at)", { count: "exact", head: true })
      .eq("quiz_attempts.user_id", userId)
      .not("quiz_attempts.finished_at", "is", null)
      .in("question_id", questionIds);

  const [answered, correct] = await Promise.all([
    finishedAnswers(),
    finishedAnswers().eq("is_correct", true),
  ]);
  const error = answered.error ?? correct.error;
  if (error) {
    throw new Error(`Nu am putut calcula rata de răspunsuri corecte: ${error.message}`);
  }
  return { answered: answered.count ?? 0, correct: correct.count ?? 0 };
}

/**
 * Tot ce afișează ecranul de profil, într-o singură cerere: numele, progresul pe fiecare
 * nivel, rata de răspunsuri corecte și greșelile nerezolvate.
 * Punctele și insignele se adaugă după #20.
 */
export async function getProfileStats(): Promise<ProfileStats> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    throw new Error("Neautentificat.");
  }

  const [levels, wrongQuestions, profile, lessons, watched, passedTests, questions] =
    await Promise.all([
      getStudyTree(),
      countWrongQuestions(),
      supabase.from("profiles").select("username").eq("id", user.id).single(),
      supabase.from("lessons").select("id, level_id"),
      supabase
        .from("user_progress")
        .select("lesson_id")
        .eq("user_id", user.id)
        .eq("completed", true),
      supabase
        .from("quiz_attempts")
        .select("level_id")
        .eq("user_id", user.id)
        .eq("type", "level_test")
        .eq("passed", true),
      supabase.from("questions_public").select("id, level_id"),
    ]);

  const error =
    profile.error ?? lessons.error ?? watched.error ?? passedTests.error ?? questions.error;
  if (error) {
    throw new Error(`Nu am putut încărca progresul: ${error.message}`);
  }

  const watchedIds = new Set((watched.data ?? []).map((row) => row.lesson_id as number));
  const passedLevelIds = new Set((passedTests.data ?? []).map((row) => row.level_id as number));
  const wrongByLevel = new Map(wrongQuestions.byLevel.map((row) => [row.levelId, row.count]));

  const answers = await Promise.all(
    levels.map((level) =>
      countAnswers(
        supabase,
        user.id,
        (questions.data ?? [])
          .filter((question) => question.level_id === level.id)
          .map((question) => question.id as number),
      ),
    ),
  );

  return {
    username: profile.data?.username as string,
    levels: levels.map((level, index) => {
      const levelLessons = (lessons.data ?? []).filter((lesson) => lesson.level_id === level.id);
      const progress: LevelProgress = {
        lessonsWatched: levelLessons.filter((lesson) => watchedIds.has(lesson.id as number)).length,
        lessonsTotal: levelLessons.length,
        practiceDone: level.steps.practice,
        toolDone: level.steps.tool,
        testPassed: passedLevelIds.has(level.id),
      };
      return {
        levelId: level.id,
        levelName: level.name,
        ...progress,
        percent: levelPercent(progress),
        correctRate: correctRate(answers[index].correct, answers[index].answered),
        wrongQuestionsCount: wrongByLevel.get(level.id) ?? 0,
      };
    }),
    correctRate: correctRate(
      answers.reduce((sum, level) => sum + level.correct, 0),
      answers.reduce((sum, level) => sum + level.answered, 0),
    ),
    wrongQuestionsCount: wrongQuestions.total,
  };
}
