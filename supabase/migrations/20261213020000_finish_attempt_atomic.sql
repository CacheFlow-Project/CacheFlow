-------------------------------------------------------
-- #147 (review): încheierea unei încercări și salvarea scorului într-o singură tranzacție.
--
-- Înainte, finishAttempt seta întâi `finished_at` și abia apoi citea răspunsurile și salva
-- scorul. Dacă pasul al doilea eșua, încercarea rămânea încheiată cu scorul 0, fără nicio
-- cale de recuperare. Funcția de mai jos face totul atomic: fie se salvează încheierea
-- împreună cu scorul, fie nu se schimbă nimic și finalizarea se poate relua.
--
-- Regulile de produs (10/20 de întrebări, pragul de promovare) rămân în backend/attempts.ts
-- și se trimit ca parametri; aici doar se numără răspunsurile și se scrie rezultatul.
-------------------------------------------------------
CREATE OR REPLACE FUNCTION public.finish_attempt(
  p_attempt_id INT,
  p_user_id UUID,
  p_reason TEXT,
  p_test_total INT,
  p_pass_min INT
)
RETURNS TABLE (attempt_score INT, attempt_total INT, attempt_passed BOOLEAN)
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_attempt public.quiz_attempts%ROWTYPE;
  v_score INT;
  v_total INT;
  v_passed BOOLEAN;
BEGIN
  -- FOR UPDATE: un singur apel poate încheia încercarea. Un răspuns salvat în paralel
  -- (triggerul de pe attempt_answers ține rândul cu FOR SHARE) e fie așteptat și numărat,
  -- fie respins după încheiere.
  SELECT * INTO v_attempt
  FROM public.quiz_attempts
  WHERE id = p_attempt_id
    AND user_id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Încercarea nu există sau nu îți aparține.' USING ERRCODE = 'P0001';
  END IF;
  IF v_attempt.finished_at IS NOT NULL THEN
    RAISE EXCEPTION 'Încercarea este deja încheiată.' USING ERRCODE = 'P0001';
  END IF;

  IF v_attempt.type IN ('level_test', 'final_exam') THEN
    -- Fără set de întrebări testul nu se poate încheia, iar încercarea rămâne neschimbată.
    IF v_attempt.question_ids IS NULL OR jsonb_array_length(v_attempt.question_ids) = 0 THEN
      RAISE EXCEPTION 'Testul nu poate fi încheiat fără set de întrebări.' USING ERRCODE = 'P0001';
    END IF;

    -- Se numără doar răspunsurile la întrebările servite (scorul nu poate depăși setul).
    SELECT COUNT(*) FILTER (WHERE aa.is_correct)
    INTO v_score
    FROM public.attempt_answers aa
    WHERE aa.attempt_id = p_attempt_id
      AND v_attempt.question_ids @> to_jsonb(aa.question_id);

    v_total := p_test_total;
    v_passed := p_reason = 'completed' AND v_score >= p_pass_min;
  ELSE
    -- Exersarea nu are prag: totalul e numărul de răspunsuri date.
    SELECT COUNT(*) FILTER (WHERE aa.is_correct), COUNT(*)
    INTO v_score, v_total
    FROM public.attempt_answers aa
    WHERE aa.attempt_id = p_attempt_id;

    v_passed := NULL;
  END IF;

  UPDATE public.quiz_attempts
  SET finished_at = NOW(),
      ended_reason = p_reason,
      score = v_score,
      total_questions = v_total,
      passed = v_passed
  WHERE id = p_attempt_id;

  RETURN QUERY SELECT v_score, v_total, v_passed;
END;
$$;

-- Funcția se apelează doar de pe server (service_role). Din browser nu trebuie să se poată
-- încheia o încercare ocolind finishAttempt.
REVOKE ALL ON FUNCTION public.finish_attempt(INT, UUID, TEXT, INT, INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finish_attempt(INT, UUID, TEXT, INT, INT) TO service_role;
