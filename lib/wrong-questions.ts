// Logica pură pentru „Întrebările mele greșite” (#88), fără acces la baza de date.

/** O greșeală nerezolvată, cu starea încercării din care provine. */
export type UnresolvedMistake = {
  questionId: number;
  attemptType: string;
  attemptFinished: boolean;
};

/**
 * Id-urile întrebărilor care pot apărea în listă. Greșelile dintr-un test de nivel sau
 * examen neîncheiat rămân ascunse: altfel userul ar afla în timpul testului ce a greșit
 * (AGENTS.md §7). Cele de la exersare apar imediat.
 */
export function visibleMistakeIds(mistakes: readonly UnresolvedMistake[]): number[] {
  const visible = mistakes.filter(
    (mistake) => mistake.attemptType === "practice" || mistake.attemptFinished,
  );
  return [...new Set(visible.map((mistake) => mistake.questionId))];
}

export type LevelGroup<Q> = {
  levelId: number;
  levelName: string;
  /** Câte întrebări greșite sunt în acest nivel. */
  count: number;
  questions: Q[];
};

/** Grupează întrebările pe nivel, în ordinea nivelurilor. Nivelurile fără greșeli lipsesc. */
export function groupByLevel<Q extends { levelId: number }>(
  levels: readonly { id: number; title: string }[],
  questions: readonly Q[],
): LevelGroup<Q>[] {
  return levels
    .map((level) => {
      const own = questions.filter((question) => question.levelId === level.id);
      return { levelId: level.id, levelName: level.title, count: own.length, questions: own };
    })
    .filter((group) => group.count > 0);
}
