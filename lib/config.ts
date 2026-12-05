// Valorile aplicației care se pot schimba fără să le cauți prin cod.
// Lângă fiecare valoare e scrisă decizia din care vine, ca să știm de ce are valoarea asta.

/**
 * Suma maximă (în lei) acceptată într-un câmp al simulatorului de buget: venit, fiecare
 * cheltuială și cheltuiala neprevăzută. Decizie PO în #148 (4 dec. 2026). Limita păstrează
 * calculele exacte; la sume foarte mari, soldul ieșea greșit.
 */
export const BUDGET_MAX_AMOUNT_LEI = 100_000;
