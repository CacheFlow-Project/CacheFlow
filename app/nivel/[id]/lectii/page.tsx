import { Suspense } from "react";
import { getLessons } from "@/backend/lessons";
import LoadingState from "@/components/LoadingState";
import { LEVELS } from "@/lib/levels";
import OpenLevel from "../OpenLevel";
import LessonList from "./LessonList";

type LectiiPageProps = { params: Promise<{ id: string }> };

// Doar adresele cunoscute la build (bara de sus are nevoie de ele); starea vine de pe server.
export function generateStaticParams() {
  return LEVELS.map((level) => ({ id: String(level.id) }));
}

export default function LectiiPage({ params }: LectiiPageProps) {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-8">
      <Suspense fallback={<LoadingState label="Se încarcă lecțiile…" />}>
        <OpenLevel params={params}>
          {(level) => (
            <>
              <h1 className="mt-2 text-2xl font-bold">Lecții video – Nivelul {level.id}</h1>
              <div className="mt-6">
                <Lessons levelId={level.id} />
              </div>
            </>
          )}
        </OpenLevel>
      </Suspense>
    </main>
  );
}

async function Lessons({ levelId }: { levelId: number }) {
  return <LessonList levelId={levelId} lessons={await getLessons(levelId)} />;
}
