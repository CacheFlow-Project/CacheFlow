// Selecția întrebărilor pentru testul de nivel (#86).
// Funcție pură, fără acces la baza de date, ca să poată fi testată unitar.
// Regula de produs: 10 întrebări, preferând întrebările noi față de cele din
// încercarea anterioară (AGENTS.md §7, tichetul #86).

/** Numărul de întrebări dintr-un test de nivel (regulă de produs: 10). */
export const LEVEL_TEST_QUESTION_COUNT = 10;

/** Amestecare Fisher-Yates (copie, nu modifică originalul). */
function fisherYates<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Alege `count` întrebări din `pool`, evitând pe cât posibil întrebările din
 * `previousIds` (încercarea anterioară). Preferă întrebările noi; dacă nu sunt
 * destule, completează cu cele deja folosite. `shuffle` e injectabil ca să poată
 * fi testat determinist.
 */
export function selectTestItems<T extends { id: number }>(
  pool: readonly T[],
  previousIds: readonly number[],
  count: number = LEVEL_TEST_QUESTION_COUNT,
  shuffle: <U>(items: readonly U[]) => U[] = fisherYates,
): T[] {
  const previous = new Set(previousIds);
  const fresh = pool.filter((item) => !previous.has(item.id));
  const repeated = pool.filter((item) => previous.has(item.id));
  // Întâi cele noi (amestecate), apoi completăm cu cele vechi doar dacă e nevoie.
  return [...shuffle(fresh), ...shuffle(repeated)].slice(0, count);
}
