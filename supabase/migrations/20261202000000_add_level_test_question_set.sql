-------------------------------------------------------
-- #86 (review): persistă setul de întrebări atribuit unei încercări de test.
--
-- Setul celor 10 întrebări servite la startLevelTest trebuie reținut pe server,
-- ca saveTestAnswer să poată respinge răspunsurile la întrebări din afara testului
-- (care altfel ar intra în scor). Coloana e folosită doar de încercările `level_test`;
-- rămâne NULL pentru `practice` / `final_exam`.
-------------------------------------------------------
ALTER TABLE public.quiz_attempts
  ADD COLUMN IF NOT EXISTS question_ids JSONB;

-- Dacă există, trebuie să fie un array JSON (listă de id-uri de întrebări).
ALTER TABLE public.quiz_attempts
  DROP CONSTRAINT IF EXISTS check_question_ids_is_array,
  ADD CONSTRAINT check_question_ids_is_array
  CHECK (question_ids IS NULL OR jsonb_typeof(question_ids) = 'array');
