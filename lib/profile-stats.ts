// Calculul progresului pentru ecranul de profil (#97). Funcții pure, fără baza de date.

export type LevelProgress = {
  lessonsWatched: number;
  lessonsTotal: number;
  practiceDone: boolean;
  toolDone: boolean;
  testPassed: boolean;
};

/**
 * Procentul parcurs dintr-un nivel: lecții, exersare, instrument și test, câte 25%.
 * Partea de lecții crește proporțional: 2 lecții din 4 înseamnă 12,5%. Rezultatul e întreg.
 */
export function levelPercent(progress: LevelProgress): number {
  const { lessonsWatched, lessonsTotal, practiceDone, toolDone, testPassed } = progress;
  const lessons = lessonsTotal > 0 ? Math.min(lessonsWatched / lessonsTotal, 1) : 0;
  const steps = [practiceDone, toolDone, testPassed].filter(Boolean).length;
  return Math.round((lessons + steps) * 25);
}

/** Rata de răspunsuri corecte (0–100, întreg), sau null dacă nu există răspunsuri. */
export function correctRate(correct: number, answered: number): number | null {
  return answered > 0 ? Math.round((correct / answered) * 100) : null;
}
