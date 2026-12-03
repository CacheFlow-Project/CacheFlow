"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { checkPracticeAnswer, finishPractice, startPractice } from "@/backend/practice";
import Button from "@/components/Button";
import Card from "@/components/Card";
import FormAlert from "@/components/FormAlert";
import ProgressBar from "@/components/ProgressBar";
import QuestionCard from "@/components/QuestionCard";

type PracticeSession = Awaited<ReturnType<typeof startPractice>>;
type Feedback = { correct: number[]; explanation?: string };
type Result = { score: number; total: number };

type PracticeQuizProps = { levelId: number };

export default function PracticeQuiz({ levelId }: PracticeQuizProps) {
  const router = useRouter();
  const [session, setSession] = useState<PracticeSession | null>(null);
  const [index, setIndex] = useState(0);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  // Pornește doar la click: fiecare pornire creează o încercare în baza de date.
  async function start() {
    setError("");
    setPending(true);
    try {
      const next = await startPractice(levelId);
      setSession(next);
      setIndex(0);
      setFeedback(null);
      setResult(null);
    } catch {
      setError("Nu am putut porni exersarea. Încearcă din nou.");
    }
    setPending(false);
  }

  // Răspunsul corect și explicația vin de pe server abia după trimitere.
  async function handleSubmit(current: PracticeSession, selected: number[]) {
    const answer = await checkPracticeAnswer(
      current.attemptId,
      current.questions[index].id as number,
      selected,
    );
    if (!answer.correctAnswers) throw new Error("Răspuns neașteptat de la server.");
    setFeedback({ correct: answer.correctAnswers, explanation: answer.explanation ?? undefined });
  }

  async function handleNext(current: PracticeSession) {
    if (index + 1 < current.questions.length) {
      setFeedback(null);
      setIndex(index + 1);
      return;
    }
    // A doua apăsare, cât timp se salvează, ar încerca să încheie încercarea încă o dată.
    if (pending) return;
    setError("");
    setPending(true);
    try {
      setResult(await finishPractice(current.attemptId));
      router.refresh();
    } catch {
      setError("Nu am putut salva rezultatul. Încearcă din nou.");
    }
    setPending(false);
  }

  if (result) {
    const allCorrect = result.score === result.total;
    return (
      <Card>
        <ProgressBar value={100} label="Progres exersare" />
        <p className="text-muted mt-6 text-sm">Scorul tău</p>
        <p className="text-3xl font-bold">
          {result.score}/{result.total}
        </p>
        <p className="mt-2">
          {allCorrect
            ? "Bravo! Ai răspuns corect la toate întrebările."
            : "Continuă să exersezi. Fiecare greșeală te ajută să înveți."}
        </p>
        <div className="mt-6 flex flex-col gap-3">
          {error && <FormAlert message={error} />}
          <Button variant="secondary" disabled={pending} onClick={start}>
            {pending ? "Se încarcă…" : "Exersează din nou"}
          </Button>
          <Link
            href={`/nivel/${levelId}/instrument`}
            className="bg-primary text-primary-foreground hover:bg-primary/90 inline-flex min-h-11 items-center justify-center rounded-lg px-5 py-2 text-base font-semibold"
          >
            Continuă la instrument
          </Link>
        </div>
      </Card>
    );
  }

  if (!session) {
    return (
      <Card className="flex flex-col gap-3">
        {error && <FormAlert message={error} />}
        <Button className="w-full" disabled={pending} onClick={start}>
          {pending ? "Se încarcă…" : "Începe exersarea"}
        </Button>
      </Card>
    );
  }

  const total = session.questions.length;
  // Fără întrebări nu apelăm finishPractice, ca pasul să nu se bifeze degeaba (#145).
  if (total === 0) {
    return (
      <Card>
        <p>Nu există încă întrebări pentru acest nivel.</p>
      </Card>
    );
  }

  const current = session.questions[index];
  return (
    <Card>
      <ProgressBar value={(index / total) * 100} label="Progres exersare" />
      <p className="text-muted mt-2 text-sm">
        Întrebarea {index + 1} din {total}
      </p>
      <div className="mt-4 flex flex-col gap-3">
        <QuestionCard
          key={`${session.attemptId}-${current.id}`}
          mode="practice"
          question={current.question_text as string}
          options={current.options as string[]}
          correct={feedback?.correct}
          explanation={feedback?.explanation}
          onSubmit={(selected) => handleSubmit(session, selected)}
          onNext={() => handleNext(session)}
        />
        {pending && (
          <p role="status" className="text-muted text-sm">
            Se salvează rezultatul…
          </p>
        )}
        {error && <FormAlert message={error} />}
      </div>
    </Card>
  );
}
