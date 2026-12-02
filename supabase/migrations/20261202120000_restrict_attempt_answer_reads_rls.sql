-------------------------------------------------------
-- #48 (review): ascunde corectitudinea până la finalul testului și blochează
-- scrierea directă din browser în tabelele de răspunsuri.
--
-- Problema: politicile FOR ALL de pe `attempt_answers` și `wrong_answers` lăsau
-- utilizatorul autentificat:
--   1) să CITEASCĂ direct `is_correct` și greșelile în timpul unui test/examen
--      neîncheiat, deci să vadă corectitudinea înainte de final (AGENTS.md §7);
--   2) să SCRIE direct (INSERT/UPDATE) rânduri cu `is_correct = true`, ocolind
--      evaluarea de pe server.
--
-- Toate scrierile legitime se fac prin `service_role` (Server Actions), care ocolește
-- RLS. Prin urmare userul autentificat nu mai primește nicio politică de scriere, iar
-- citirea e permisă doar după ce corectitudinea nu mai e sensibilă.
-------------------------------------------------------

-------------------------------------------------------
-- 1. ATTEMPT_ANSWERS: doar CITIRE, și doar pentru încercări ÎNCHEIATE.
-- Înainte de `finished_at`, `is_correct` nu trebuie să ajungă în browser. Scorul se
-- calculează pe server, iar review-ul testului e servit tot de pe server (service_role).
-------------------------------------------------------
DROP POLICY IF EXISTS "Utilizatorul isi administreaza raspunsurile din incercari" ON public.attempt_answers;
DROP POLICY IF EXISTS "Utilizatorul citeste raspunsurile din incercari incheiate" ON public.attempt_answers;

CREATE POLICY "Utilizatorul citeste raspunsurile din incercari incheiate"
  ON public.attempt_answers FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.quiz_attempts qa
      WHERE qa.id = attempt_answers.attempt_id
        AND qa.user_id = (SELECT auth.uid())
        AND qa.finished_at IS NOT NULL
    )
  );

-------------------------------------------------------
-- 2. WRONG_ANSWERS: doar CITIRE, și doar pentru răspunsuri care NU țin de un
-- test/examen încă neîncheiat (altfel s-ar vedea ce s-a greșit în timpul testului).
-- Greșelile de la exersare rămân vizibile imediat pentru „Întrebările mele greșite".
-------------------------------------------------------
DROP POLICY IF EXISTS "Utilizatorul isi vede raspunsurile gresite" ON public.wrong_answers;
DROP POLICY IF EXISTS "Utilizatorul isi administreaza raspunsurile gresite" ON public.wrong_answers;
DROP POLICY IF EXISTS "Utilizatorul citeste raspunsurile gresite vizibile" ON public.wrong_answers;

CREATE POLICY "Utilizatorul citeste raspunsurile gresite vizibile"
  ON public.wrong_answers FOR SELECT
  TO authenticated
  USING (
    (SELECT auth.uid()) = user_id
    AND NOT EXISTS (
      SELECT 1 FROM public.quiz_attempts qa
      WHERE qa.id = wrong_answers.attempt_id
        AND qa.type IN ('level_test', 'final_exam')
        AND qa.finished_at IS NULL
    )
  );
