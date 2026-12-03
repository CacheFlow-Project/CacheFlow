-------------------------------------------------------
-- 1. PERMISIUNI LA NIVEL DE COLOANĂ PE TABELA QUESTIONS
-- Permitem SELECT doar pe coloanele non-sensibile (fără correct_answers și explanation)
-------------------------------------------------------
REVOKE ALL ON TABLE public.questions FROM anon, authenticated;

GRANT SELECT (id, external_id, level_id, lesson_id, question_text, options) 
  ON TABLE public.questions TO authenticated;

-- Ștergem TOATE politicile vechi de SELECT de pe questions ca să rămână una singură
DROP POLICY IF EXISTS "Blocare acces direct browser pe questions" ON public.questions;
DROP POLICY IF EXISTS "Nimeni nu citeste direct din questions" ON public.questions;
DROP POLICY IF EXISTS "Utilizatorii autentificati pot citi intrebarile publice" ON public.questions;

CREATE POLICY "Utilizatorii autentificati pot citi intrebarile publice" 
  ON public.questions FOR SELECT 
  TO authenticated 
  USING (true);


-------------------------------------------------------
-- 2. RE-CREARE VIEW QUESTIONS_PUBLIC CU SECURITY_INVOKER = TRUE
-- Fără avertismente în Supabase Linter!
-------------------------------------------------------
DROP VIEW IF EXISTS public.questions_public;

CREATE VIEW public.questions_public 
WITH (security_invoker = true) AS
SELECT 
  id,
  external_id,
  level_id,
  lesson_id,
  question_text,
  options
FROM public.questions;

GRANT SELECT ON public.questions_public TO authenticated;
