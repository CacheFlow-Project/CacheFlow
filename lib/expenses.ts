// Logica pură pentru cheltuielile lunii (#95), fără acces la baza de date.

/** Luna dinaintea celei date, în format „AAAA-LL” (ianuarie → decembrie anul trecut). */
export function previousMonth(month: string): string {
  const [year, number] = month.split("-").map(Number);
  return number === 1
    ? `${String(year - 1).padStart(4, "0")}-12`
    : `${String(year).padStart(4, "0")}-${String(number - 1).padStart(2, "0")}`;
}

/** Data e o zi reală din calendar („AAAA-LL-ZZ”) și face parte din luna dată. */
export function isDateInMonth(date: string, month: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date.slice(0, 7) !== month) {
    return false;
  }
  // O zi inexistentă (30 februarie) e fie invalidă, fie mutată în luna următoare.
  const parsed = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}

/** Suma e pozitivă și după rotunjirea la bani (coloana are 2 zecimale). */
export function isPositiveAmount(amount: number): boolean {
  return Number.isFinite(amount) && Math.round(amount * 100) >= 1;
}
