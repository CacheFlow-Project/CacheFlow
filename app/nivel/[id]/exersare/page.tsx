import { Suspense } from "react";
import PracticeQuiz from "@/app/chestionar/PracticeQuiz";
import LoadingState from "@/components/LoadingState";
import { LEVELS } from "@/lib/levels";
import OpenLevel from "../OpenLevel";

type ExersarePageProps = { params: Promise<{ id: string }> };

// Doar adresele cunoscute la build (bara de sus are nevoie de ele); starea vine de pe server.
export function generateStaticParams() {
  return LEVELS.map((level) => ({ id: String(level.id) }));
}

export default function ExersarePage({ params }: ExersarePageProps) {
  return (
    <main className="mx-auto w-full max-w-md px-4 py-8">
      <Suspense fallback={<LoadingState />}>
        <OpenLevel params={params}>
          {(level) => (
            <>
              <h1 className="mt-2 text-2xl font-bold">Exersare – Nivelul {level.id}</h1>
              <p className="text-muted mt-2 text-sm">
                Răspunde la întrebări și vezi imediat explicația fiecărui răspuns.
              </p>
              <div className="mt-6">
                <PracticeQuiz key={level.id} levelId={level.id} />
              </div>
            </>
          )}
        </OpenLevel>
      </Suspense>
    </main>
  );
}
