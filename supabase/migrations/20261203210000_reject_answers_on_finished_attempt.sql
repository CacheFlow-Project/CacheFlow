-------------------------------------------------------
-- #147: nu se poate scrie un răspuns într-o încercare încheiată, nici la apeluri simultane.
--
-- Înainte, saveAnswer verifica `finished_at` și abia apoi scria, în doi pași separați. Un
-- saveAnswer rulat în paralel cu finishAttempt putea scrie după încheiere. Verificarea se
-- face acum în baza de date, în aceeași tranzacție cu scrierea.
-------------------------------------------------------
CREATE OR REPLACE FUNCTION public.reject_answer_on_finished_attempt()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  -- FOR SHARE blochează rândul încercării cât durează scrierea:
  -- - dacă finishAttempt încheie încercarea chiar acum, așteptăm să termine și vedem
  --   `finished_at` setat, deci respingem;
  -- - invers, finishAttempt așteaptă ca acest răspuns să fie salvat și îl numără.
  PERFORM 1
  FROM public.quiz_attempts
  WHERE id = NEW.attempt_id
    AND finished_at IS NULL
  FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Încercarea este deja încheiată.' USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS attempt_answers_reject_finished ON public.attempt_answers;

CREATE TRIGGER attempt_answers_reject_finished
  BEFORE INSERT OR UPDATE ON public.attempt_answers
  FOR EACH ROW
  EXECUTE FUNCTION public.reject_answer_on_finished_attempt();
