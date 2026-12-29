// Regulile examenului final (#90), decise de PO la #26. Funcții pure, fără baza de date.

export const FINAL_EXAM_QUESTIONS_PER_LEVEL = 5;
export const FINAL_EXAM_QUESTION_COUNT = 20;
export const FINAL_EXAM_DURATION_MS = 25 * 60 * 1000;
/** La a 3-a greșeală examenul se oprește. */
export const FINAL_EXAM_MAX_MISTAKES = 3;

/** Termenul limită: `started_at` + 25 de minute. */
export function examDeadline(startedAt: string): Date {
  return new Date(new Date(startedAt).getTime() + FINAL_EXAM_DURATION_MS);
}

/**
 * De ce trebuie oprit examenul acum, sau null dacă nu trebuie oprit.
 * Dacă toate întrebările au primit răspuns la timp, examenul nu mai poate expira:
 * răspunsurile date după termen sunt oricum respinse la salvare.
 */
export function examStopReason(state: {
  startedAt: string;
  now: Date;
  answered: number;
  mistakes: number;
}): "timeout" | "max_mistakes" | null {
  if (state.mistakes >= FINAL_EXAM_MAX_MISTAKES) return "max_mistakes";
  if (state.answered >= FINAL_EXAM_QUESTION_COUNT) return null;
  return state.now.getTime() >= examDeadline(state.startedAt).getTime() ? "timeout" : null;
}

/**
 * Alege câte 5 întrebări din fiecare nivel. Aruncă dacă un nivel nu are destule.
 * `pick` face alegerea aleatorie (`selectTestItems` din lib/level-test).
 */
export function selectExamItems<T extends { id: number; level_id: number }>(
  pool: readonly T[],
  levelIds: readonly number[],
  pick: (items: T[], count: number) => T[],
): T[] {
  const selected = levelIds.flatMap((levelId) =>
    pick(
      pool.filter((item) => item.level_id === levelId),
      FINAL_EXAM_QUESTIONS_PER_LEVEL,
    ),
  );
  if (selected.length !== FINAL_EXAM_QUESTION_COUNT) {
    throw new Error("Nu sunt suficiente întrebări pentru examenul final.");
  }
  return selected;
}

/** Rezumatul pe niveluri (ex. Nivelul 3: 4/5), în ordinea nivelurilor. */
export function summarizeByLevel(
  levels: readonly { id: number; title: string }[],
  review: readonly { levelId: number; isCorrect: boolean }[],
) {
  return levels
    .map((level) => {
      const own = review.filter((item) => item.levelId === level.id);
      return {
        levelId: level.id,
        levelName: level.title,
        score: own.filter((item) => item.isCorrect).length,
        total: own.length,
      };
    })
    .filter((level) => level.total > 0);
}
