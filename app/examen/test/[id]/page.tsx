import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { getStudyTree } from "@/backend/levels";
import LoadingState from "@/components/LoadingState";
import { LEVELS } from "@/lib/levels";
import LevelTest from "./LevelTest";

type TestPageProps = { params: Promise<{ id: string }> };

// Doar adresele cunoscute la build; starea nivelului vine de pe server, la fiecare cerere.
export function generateStaticParams() {
  return LEVELS.map((level) => ({ id: String(level.id) }));
}

// Testul de nivel (#87): 10 întrebări fără feedback, apoi rezultatul cu explicațiile.
export default function TestPage({ params }: TestPageProps) {
  return (
    <main className="mx-auto w-full max-w-md px-4 py-8">
      <Suspense fallback={<LoadingState label="Se pregătește testul…" />}>
        <TestContent params={params} />
      </Suspense>
    </main>
  );
}

async function TestContent({ params }: TestPageProps) {
  const { id } = await params;
  // Starea nivelului e diferită pentru fiecare utilizator, deci se citește la fiecare cerere.
  await connection();
  const levels = await getStudyTree();
  const index = levels.findIndex((level) => level.id === Number(id));
  if (index === -1) notFound();

  const level = levels[index];
  // Testul se deschide doar după ce nivelul e studiat; altfel, înapoi la lista testelor.
  if (level.state !== "studied") redirect("/examen");

  return (
    <>
      <p className="text-muted text-sm">Testul Nivelului {index + 1}</p>
      <h1 className="mt-1 text-2xl font-bold">{level.name}</h1>
      <div className="mt-6">
        <LevelTest key={level.id} levelId={level.id} />
      </div>
    </>
  );
}
