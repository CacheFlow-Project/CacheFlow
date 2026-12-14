"use client";

import { useEffect, useRef, useState } from "react";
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

// Ținta specială pentru butonul Înapoi al browserului (în rest, ținta e adresa unui link).
const BACK = "back";

const LINK_CLASSES =
  "bg-primary text-primary-foreground hover:bg-primary/90 inline-flex min-h-12 w-full items-center justify-center rounded-xl px-5 py-2 font-semibold";

export default function LevelTest({ levelId }: LevelTestProps) {
  const router = useRouter();
  const [session, setSession] = useState<TestSession | null>(null);
  const [index, setIndex] = useState(0);
  const [result, setResult] = useState<TestResult | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  // Unde ar ajunge utilizatorul dacă iese din test: adresa unui link, "/examen" (butonul
  // „Ieși din test”) sau BACK. Cât timp e null, confirmarea de ieșire nu se afișează.
  const [exitTo, setExitTo] = useState<string | null>(null);
  const confirmRef = useRef<HTMLDivElement>(null);
  // true după ce utilizatorul a confirmat ieșirea, ca navigarea să nu mai fie oprită.
  const leavingRef = useRef(false);
  // Intrarea în plus din istoric (pentru butonul Înapoi) se adaugă o singură dată.
  const historyGuardRef = useRef(false);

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

  // Linkurile din aplicație (meniu, logo, bara de jos) schimbă pagina fără reîncărcare, deci
  // beforeunload nu le prinde. Cât timp testul e în desfășurare, un click pe un link către
  // altă pagină e oprit și apare confirmarea de ieșire (#164, review).
  useEffect(() => {
    if (!inProgress) return;
    function interceptLink(event: MouseEvent) {
      if (leavingRef.current || event.defaultPrevented || event.button !== 0) return;
      // Ctrl/Cmd/Shift + click deschide linkul în altă filă: testul rămâne deschis aici.
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(link instanceof HTMLAnchorElement)) return;
      if (link.target && link.target !== "_self") return;
      const url = new URL(link.href);
      // Linkurile spre alte site-uri reîncarcă pagina, deci le prinde deja beforeunload.
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      setExitTo(url.pathname + url.search + url.hash);
    }
    // Faza de captură: rulează înaintea linkului, ca navigarea să nu mai pornească.
    document.addEventListener("click", interceptLink, true);
    return () => document.removeEventListener("click", interceptLink, true);
  }, [inProgress]);

  // Butonul Înapoi al browserului: la începutul testului adăugăm în istoric o intrare cu
  // aceeași adresă. Înapoi consumă intrarea aceea în loc să părăsească pagina; o punem la
  // loc și afișăm confirmarea.
  useEffect(() => {
    if (!inProgress) return;
    if (!historyGuardRef.current) {
      window.history.pushState(window.history.state, "", window.location.href);
      historyGuardRef.current = true;
    }
    function interceptBack() {
      if (leavingRef.current) return;
      window.history.pushState(window.history.state, "", window.location.href);
      setExitTo(BACK);
    }
    window.addEventListener("popstate", interceptBack);
    return () => window.removeEventListener("popstate", interceptBack);
  }, [inProgress]);

  // La rezultat, testul nu mai e în desfășurare: scoatem intrarea adăugată în istoric, ca un
  // singur Înapoi să ducă la pagina de dinainte (#164, review). Ascultătorul de mai sus e deja
  // scos când rulează efectul acesta, deci întoarcerea nu mai deschide confirmarea.
  useEffect(() => {
    if (result !== null && historyGuardRef.current) {
      historyGuardRef.current = false;
      window.history.back();
    }
  }, [result]);

  // Confirmarea apare jos, sub întrebare: o aducem în ecran, ca să se vadă după un click în meniu.
  useEffect(() => {
    if (exitTo !== null) {
      confirmRef.current?.scrollIntoView({ block: "center" });
    }
  }, [exitTo]);

  function leaveTest() {
    if (exitTo === null) return;
    leavingRef.current = true;
    if (exitTo === BACK) {
      // Sărim peste intrarea adăugată pentru test și ajungem la pagina de dinainte.
      window.history.go(-2);
    } else {
      // replace, nu push: noua pagină ia locul intrării adăugate pentru test, ca Înapoi de pe
      // ea să ducă la test, nu la o copie a lui.
      router.replace(exitTo);
    }
  }

  // Pornește doar la click: fiecare pornire creează o încercare nouă, cu alte întrebări.
  async function start() {
    setError("");
    setPending(true);
    try {
      const next = await startLevelTest(levelId);
      setSession(next);
      setIndex(0);
      setResult(null);
      setExitTo(null);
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
    setExitTo(null);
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

  // „Ieși din test” și confirmarea de ieșire. Apar și sub întrebare, și pe ecranul în care
  // se calculează rezultatul, ca un click în meniu să nu rămână fără răspuns.
  const exitControls = (
    <div className="border-border mt-6 border-t pt-4">
      {exitTo !== null ? (
        <div ref={confirmRef} role="alert" className="flex flex-col gap-3">
          <p className="font-semibold">Sigur vrei să ieși? Testul nu se salvează.</p>
          <Button variant="secondary" className="w-full" onClick={() => setExitTo(null)}>
            Rămân în test
          </Button>
          <button
            type="button"
            onClick={leaveTest}
            className="border-wrong text-wrong hover:bg-wrong-soft inline-flex min-h-12 w-full items-center justify-center rounded-xl border px-5 py-2 font-semibold"
          >
            Ies din test
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setExitTo("/examen")}
          className="text-muted hover:text-foreground min-h-11 text-sm font-semibold underline"
        >
          Ieși din test
        </button>
      )}
    </div>
  );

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
        {exitControls}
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

      {exitControls}
    </Card>
  );
}
