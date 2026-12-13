"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type LessonForLevel, markLessonWatched } from "@/backend/lessons";
import Button from "@/components/Button";
import Card from "@/components/Card";
import FormAlert from "@/components/FormAlert";
import { CheckIcon } from "@/components/icons";
import { formatDuration, getEmbedUrl } from "@/lib/video";

type LessonListProps = {
  levelId: number;
  lessons: LessonForLevel[];
};

export default function LessonList({ levelId, lessons }: LessonListProps) {
  const router = useRouter();
  // Marcate acum; restul vin deja marcate de pe server.
  const [justWatched, setJustWatched] = useState<number[]>([]);
  const [pendingId, setPendingId] = useState<number | null>(null);
  const [errorId, setErrorId] = useState<number | null>(null);

  const isWatched = (lesson: LessonForLevel) => lesson.watched || justWatched.includes(lesson.id);

  async function handleDone(lessonId: number) {
    setErrorId(null);
    setPendingId(lessonId);
    try {
      await markLessonWatched(lessonId);
      setJustWatched((previous) => [...previous, lessonId]);
      router.refresh();
    } catch {
      setErrorId(lessonId);
    }
    setPendingId(null);
  }

  if (lessons.length === 0) {
    return (
      <Card>
        <p>Nu există încă lecții pentru acest nivel.</p>
      </Card>
    );
  }

  return (
    <>
      <ol className="flex flex-col gap-4">
        {lessons.map((lesson) => {
          const embedUrl = getEmbedUrl(lesson.video_url);
          const watched = isWatched(lesson);
          return (
            <li key={lesson.id}>
              <Card>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h2 className="min-w-0 text-lg font-bold break-words">{lesson.title}</h2>
                  {watched && (
                    <span className="text-correct inline-flex items-center gap-1 text-sm font-semibold">
                      <CheckIcon className="size-4" />
                      Vizionată
                    </span>
                  )}
                </div>
                {lesson.duration_sec > 0 && (
                  <p className="text-muted mt-1 text-sm">
                    Durată: {formatDuration(lesson.duration_sec)}
                  </p>
                )}
                {embedUrl ? (
                  <iframe
                    src={embedUrl}
                    title={lesson.title}
                    loading="lazy"
                    allow="fullscreen; encrypted-media; picture-in-picture"
                    allowFullScreen
                    referrerPolicy="strict-origin-when-cross-origin"
                    className="border-border mt-4 aspect-video w-full rounded-xl border"
                  />
                ) : (
                  <p className="bg-tint mt-4 rounded-xl p-4">Clipul nu este încă disponibil.</p>
                )}
                {errorId === lesson.id && (
                  <div className="mt-4">
                    <FormAlert message="Nu am putut salva progresul. Încearcă din nou." />
                  </div>
                )}
                {!watched && embedUrl && (
                  <Button
                    className="mt-4 w-full"
                    disabled={pendingId !== null}
                    onClick={() => handleDone(lesson.id)}
                  >
                    {pendingId === lesson.id ? "Se salvează…" : "Am terminat lecția"}
                  </Button>
                )}
              </Card>
            </li>
          );
        })}
      </ol>
      {lessons.every(isWatched) && (
        <Link
          href={`/nivel/${levelId}/exersare`}
          className="bg-primary text-primary-foreground hover:bg-primary/90 mt-6 flex min-h-12 items-center justify-center rounded-xl px-5 py-2 font-semibold"
        >
          Continuă la exersare
        </Link>
      )}
    </>
  );
}
