-------------------------------------------------------
-- #150: id stabil pentru lecții și arhivarea întrebărilor scoase din JSON.
-------------------------------------------------------

-------------------------------------------------------
-- 1. LECȚII: id stabil (ex. "L1-L01"), folosit de seed în locul poziției.
-- Rămâne nullable până la primul seed după migrație, care îl completează
-- pe rândurile existente după poziție (progresul din user_progress rămâne legat de ele).
-------------------------------------------------------
ALTER TABLE public.lessons
  ADD COLUMN IF NOT EXISTS external_id TEXT;

ALTER TABLE public.lessons
  ADD CONSTRAINT lessons_external_id_key UNIQUE (external_id);

-- Poziția rămâne unică în nivel, dar verificarea se face la finalul tranzacției,
-- ca seed-ul să poată muta lecțiile (ex. o lecție nouă pe poziția 1) într-un singur upsert.
ALTER TABLE public.lessons
  DROP CONSTRAINT IF EXISTS lessons_level_id_position_key;

ALTER TABLE public.lessons
  ADD CONSTRAINT lessons_level_id_position_key
  UNIQUE (level_id, position) DEFERRABLE INITIALLY DEFERRED;

-------------------------------------------------------
-- 2. ÎNTREBĂRI: arhivare în loc de ștergere.
-- O întrebare scoasă din JSON primește archived_at și nu mai apare la exersare,
-- test sau examen. Rândul rămâne, deci attempt_answers și wrong_answers nu se pierd.
-------------------------------------------------------
ALTER TABLE public.questions
  ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;

-- Rulează după 20261203180000_fix_questions_public_view.sql (#158) și după 20261212000000 (#178) și păstrează tot ce face
-- aceasta: security_invoker = false, security_barrier = true și doar dreptul de citire pentru
-- cei logați. În plus, ascunde întrebările arhivate.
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
FROM public.questions
WHERE archived_at IS NULL;

REVOKE ALL ON public.questions_public FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.questions_public TO authenticated;
