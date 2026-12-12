-- #178: încercarea se creează la început, iar scorul și numărul de întrebări se scriu la final.
-- 20261112000001 a încercat să pună DEFAULT 0 cu ADD COLUMN IF NOT EXISTS, dar coloanele
-- existau deja din schema inițială, deci au rămas NOT NULL fără valoare implicită.
ALTER TABLE public.quiz_attempts
  ALTER COLUMN score SET DEFAULT 0,
  ALTER COLUMN total_questions SET DEFAULT 0;
