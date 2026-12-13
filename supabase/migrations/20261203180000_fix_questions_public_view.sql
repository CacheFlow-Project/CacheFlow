-- #145: questions_public nu întorcea nicio întrebare.
--
-- View-ul citea cu drepturile utilizatorului (security_invoker = true), iar politica de pe
-- `questions` îi ascunde toate rândurile (USING (false)). Acum citește cu drepturile
-- proprietarului, deci trece de acea politică. Expune doar coloanele de mai jos: fără
-- `correct_answers` și fără `explanation`. Tabela `questions` rămâne necitibilă din browser.
DROP VIEW IF EXISTS public.questions_public;

CREATE VIEW public.questions_public
WITH (security_invoker = false, security_barrier = true) AS
SELECT
  id,
  external_id,
  level_id,
  lesson_id,
  question_text,
  options
FROM public.questions;

-- Supabase dă implicit toate drepturile pe obiectele noi. Aici ar fi periculos: prin acest
-- view s-ar putea scrie în `questions` ocolind RLS. Lăsăm doar citirea, doar pentru cei logați.
REVOKE ALL ON public.questions_public FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.questions_public TO authenticated;
