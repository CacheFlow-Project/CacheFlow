import type { ReactNode } from "react";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { getStudyTree } from "@/backend/levels";
import BackLink from "@/components/BackLink";
import type { Level } from "@/lib/levels";

type OpenLevelProps = {
  params: Promise<{ id: string }>;
  children: (level: Level) => ReactNode;
};

// Nivelul din URL, pentru pașii lui (exersare, instrument). Un nivel blocat trimite
// la pagina nivelului, care explică de ce e blocat.
export default async function OpenLevel({ params, children }: OpenLevelProps) {
  const { id } = await params;
  // Clientul Supabase citește ceasul (expirarea sesiunii), deci randăm doar la cerere.
  await connection();
  const level = (await getStudyTree()).find((item) => item.id === Number(id));
  if (!level) notFound();
  if (level.state === "locked") redirect(`/nivel/${level.id}`);

  return (
    <>
      <BackLink href={`/nivel/${level.id}`} label={`Nivelul ${level.id}`} />
      {children(level)}
    </>
  );
}
