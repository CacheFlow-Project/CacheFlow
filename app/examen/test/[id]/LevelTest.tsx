"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { finishLevelTest, saveTestAnswer, startLevelTest } from "@/backend/level-test";
import Button from "@/components/Button";
import Card from "@/components/Card";
import FormAlert from "@/components/FormAlert";
import LoadingState from "@/components/LoadingState";
import ProgressBar from "@/components/ProgressBar";
import QuestionCard from "@/components/QuestionCard";
import { LEVEL_TEST_QUESTION_COUNT } from "@/lib/level-test";

type TestSession = Awaited<ReturnType<typeof startLevelTest>>;
type TestResult = Awaited<ReturnType<typeof finishLevelTest>>;

type LevelTestProps = { levelId: number };

const LINK_CLASSES =
  "bg-primary text-primary-foreground hover:bg-primary/90 inline-flex min-h-12 w-full items-center justify-center rounded-xl px-5 py-2 font-semibold";

export default function LevelTest({ levelId }: LevelTestProps) {
  const router = useRouter();
  const [session, setSession] = useState<TestSession | null>(null);
  const [index, setIndex] = useState(0);
  const [result, setResult] = useState<TestResult | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [confirmExit, setConfirmExit] = useState(false);

  const inProgress = session !== null && result === null;

  // Cât timp testul e în desfășurare, browserul cere confirmare la închiderea sau
  // reîncărcarea paginii: un test întrerupt nu se salvează.
  useEffect(() => {
    if (!inProgress) return;
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [inProgress]);

  // Pornește doar la click: fiecare pornire creează o încercare nouă, cu alte întrebări.
  async function start() {
    setError("");
    setPending(true);
    try {
      const next = await startLevelTest(levelId);
      setSession(next);
      setIndex(0);
      setResult(null);
      setConfirmExit(false);
    } catch {
      setError("Nu am putut porni testul. Încearcă din nou.");
    }
    setPending(false);
  }

  async function finish(current: TestSession) {
    setError("");
    setPending(true);
    try {
      setResult(await finishLevelTest(current.attemptId));
      router.refresh();
    } catch {
      setError("Nu am putut calcula rezultatul. Încearcă din nou.");
    }
    setPending(false);
  }

  // Răspunsul se salvează pe server, fără să afle dacă e corect. Dacă salvarea eșuează,
  // QuestionCard afișează eroarea și lasă utilizatorul să trimită din nou.
  async function handleSubmit(current: TestSession, selected: number[]) {
    await saveTestAnswer(current.attemptId, current.questions[index].id, selected);
    setConfirmExit(false);
    if (index + 1 < current.questions.length) {
      setIndex(index + 1);
      return;
    }
    setIndex(current.questions.length);
    await finish(current);
  }

  if (result) {
    const passed = result.passed === true;
    return (
      <>
        <Card>
          <p
            className={`inline-flex rounded-full px-3 py-1 text-sm font-bold ${passed ? "bg-correct-soft text-correct" : "bg-wrong-soft text-wrong"}`}
          >
            {passed ? "Admis" : "Respins"}
          </p>
          <p className="text-muted mt-4 text-sm">Scorul tău</p>
          <p className="text-3xl font-bold">
            {result.score}/{result.total}
          </p>
          <p className="mt-2">
            {passed
              ? "Felicitări! Ai trecut testul acestui nivel."
              : "Nu ai trecut testul de data asta. Poți încerca din nou, cu alte întrebări."}
          </p>
          <div className="mt-6 flex flex-col gap-3">
            {error && <FormAlert message={error} />}
            {passed ? (
              <Link href="/examen" className={LINK_CLASSES}>
                Înapoi la Examen
              </Link>
            ) : (
              <Button className="w-full" disabled={pending} onClick={start}>
                {pending ? "Se încarcă…" : "Reia cu alte întrebări"}
              </Button>
            )}
          </div>
        </Card>

        <h2 className="mt-8 text-xl font-bold">Răspunsurile tale</h2>
        <ol className="mt-4 flex flex-col gap-4">
          {result.review.map((item, position) => (
            <li key={item.questionId}>
              <Card>
                <p className="text-muted mb-2 text-sm">
                  Întrebarea {position + 1} din {result.review.length}
                </p>
                <QuestionCard
                  mode="review"
                  question={item.questionText}
                  options={item.options}
                  correct={item.correctAnswers}
                  explanation={item.explanation ?? undefined}
                  givenAnswer={item.selected}
                />
              </Card>
            </li>
          ))}
        </ol>
      </>
    );
  }

  if (!session) {
    return (
      <Card className="flex flex-col gap-3">
        <p>
          Testul are {LEVEL_TEST_QUESTION_COUNT} întrebări, fără limită de timp. Afli ce ai răspuns
          corect abia la final. Pentru a trece testul ai nevoie de cel puțin 9 răspunsuri corecte.
        </p>
        {error && <FormAlert message={error} />}
        <Button className="w-full" disabled={pending} onClick={start}>
          {pending ? "Se încarcă…" : "Începe testul"}
        </Button>
      </Card>
    );
  }

  const total = session.questions.length;

  // Toate răspunsurile sunt trimise; se calculează rezultatul (sau a eșuat calculul).
  if (index >= total) {
    return (
      <Card className="flex flex-col gap-3">
        {pending && <LoadingState label="Se calculează rezultatul…" />}
        {!pending && error && (
          <>
            <FormAlert message={error} />
            <Button className="w-full" onClick={() => finish(session)}>
              Încearcă din nou
            </Button>
          </>
        )}
      </Card>
    );
  }

  const current = session.questions[index];
  return (
    <Card>
      <ProgressBar value={(index / total) * 100} label="Progres test" />
      <p className="text-muted mt-2 text-sm">
        Întrebarea {index + 1} din {total}
      </p>
      <div className="mt-4">
        <QuestionCard
          key={`${session.attemptId}-${current.id}`}
          mode="test"
          question={current.question_text}
          options={current.options}
          onSubmit={(selected) => handleSubmit(session, selected)}
        />
      </div>

      <div className="border-border mt-6 border-t pt-4">
        {confirmExit ? (
          <div role="alert" className="flex flex-col gap-3">
            <p className="font-semibold">Sigur vrei să ieși? Testul nu se salvează.</p>
            <Button variant="secondary" className="w-full" onClick={() => setConfirmExit(false)}>
              Rămân în test
            </Button>
            <Link
              href="/examen"
              className="border-wrong text-wrong hover:bg-wrong-soft inline-flex min-h-12 w-full items-center justify-center rounded-xl border px-5 py-2 font-semibold"
            >
              Ies din test
            </Link>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmExit(true)}
            className="text-muted hover:text-foreground min-h-11 text-sm font-semibold underline"
          >
            Ieși din test
          </button>
        )}
      </div>
    </Card>
  );
}
