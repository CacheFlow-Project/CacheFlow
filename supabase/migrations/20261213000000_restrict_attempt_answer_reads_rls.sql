-------------------------------------------------------
-- #48 (review): ascunde corectitudinea din tabelele de răspunsuri până la finalul testului.
--
-- Scrierile din browser erau DEJA blocate din migrația 20261126000000 (politicile pentru
-- `authenticated` sunt doar SELECT; toate scrierile se fac prin `service_role`). Problema
-- rămasă e CITIREA: acea migrație a lăsat pe `attempt_answers` politica permisivă
-- „Utilizatorul isi vede raspunsurile din incercari", care expune `is_correct` ORICÂND.
-- Astfel userul vede corectitudinea în timpul unui test/examen neîncheiat (AGENTS.md §7) și
-- poate retrimite până iese corect. Politicile RLS se ADUNĂ (OR), deci o politică nouă mai
-- strictă NU e de ajuns cât timp cea veche rămâne — trebuie ștearsă explicit.
--
-- Aici înlocuim politicile de citire: răspunsurile unei încercări se pot citi doar după
-- `finished_at`, iar greșelile unui test/examen neîncheiat rămân ascunse (cele de la
-- exersare rămân vizibile imediat). Citirile de pe server folosesc `service_role` (ocolesc
-- RLS), deci codul trebuie aplicat ÎNAINTEA acestei migrații, altfel scorul iese 0.
-------------------------------------------------------

-------------------------------------------------------
-- 1. ATTEMPT_ANSWERS: doar CITIRE, și doar pentru încercări ÎNCHEIATE.
-- Înainte de `finished_at`, `is_correct` nu trebuie să ajungă în browser. Scorul se
-- calculează pe server, iar review-ul testului e servit tot de pe server (service_role).
-------------------------------------------------------
-- Politica permisivă rămasă din 20261126000000 — SURSA scurgerii; TREBUIE ștearsă.
DROP POLICY IF EXISTS "Utilizatorul isi vede raspunsurile din incercari" ON public.attempt_answers;
-- Numele mai vechi (din 20261112000001) și cel propriu, pentru idempotență la re-rulare.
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
