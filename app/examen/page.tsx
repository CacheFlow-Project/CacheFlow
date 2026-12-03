import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { getExamOverview } from "@/backend/exam";
import Card from "@/components/Card";
import LoadingState from "@/components/LoadingState";
import StatusBadge from "@/components/StatusBadge";
import { ArrowRightIcon, LockIcon } from "@/components/icons";

// Secțiunea Examen (#85): testele celor 4 niveluri și examenul final, cu starea fiecăruia.
// Datele vin din getExamOverview (#84) și se citesc la fiecare deschidere a paginii,
// deci stările rămân corecte după reîncărcare.
export default function ExamenPage() {
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-8 sm:py-12">
      <h1 className="text-4xl font-extrabold tracking-tight">Examen</h1>
      <p className="text-muted mt-2">
        Fiecare test se deschide după ce studiezi nivelul lui. Examenul final vine la sfârșit.
      </p>
      <Suspense fallback={<LoadingState label="Se încarcă testele…" />}>
        <ExamContent />
      </Suspense>
    </main>
  );
}

const START_LINK_CLASSES =
  "bg-primary text-primary-foreground hover:bg-primary/90 mt-4 flex min-h-12 items-center justify-center gap-2 rounded-xl px-5 font-semibold transition-all active:scale-[0.98]";

async function ExamContent() {
  // Datele sunt diferite pentru fiecare utilizator și se schimbă după fiecare test,
  // deci se citesc la fiecare cerere, nu se pregătesc dinainte.
  await connection();
  const { levelTests, finalExam } = await getExamOverview();

  return (
    <>
      <ol className="mt-8 flex flex-col gap-3">
        {levelTests.map((test, index) => {
          const number = index + 1;
          return (
            <li key={test.levelId}>
              <Card className={test.state === "locked" ? "bg-locked-soft shadow-none" : ""}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-muted text-sm">Testul Nivelului {number}</p>
                    <h2 className="text-xl font-bold">{test.levelName}</h2>
                  </div>
                  <StatusBadge status={test.state} />
                </div>

                {test.state === "locked" && (
                  <p className="text-muted mt-3 flex items-center gap-2 text-sm">
                    <LockIcon className="size-4 shrink-0" />
                    Studiază întâi Nivelul {number}.
                  </p>
                )}

                {test.state === "available" && (
                  <Link href={`/examen/test/${test.levelId}`} className={START_LINK_CLASSES}>
                    Începe testul
                    <ArrowRightIcon className="size-4" />
                  </Link>
                )}

                {test.state === "passed" && test.bestScore !== null && (
                  <p className="text-correct mt-3 font-semibold">
                    Scor: {test.bestScore}/{test.bestTotal ?? test.bestScore}
                  </p>
                )}
              </Card>
            </li>
          );
        })}
      </ol>

      <section aria-labelledby="examen-final" className="mt-8">
        <Card
          className={`border-l-[6px] ${finalExam.state === "locked" ? "border-l-border bg-locked-soft shadow-none" : "border-l-here"}`}
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-muted text-sm">La final</p>
              <h2 id="examen-final" className="text-xl font-bold">
                Examenul final
              </h2>
            </div>
            <StatusBadge status={finalExam.state} />
          </div>

          {finalExam.state === "locked" && (
            <p className="text-muted mt-3 flex items-center gap-2 text-sm">
              <LockIcon className="size-4 shrink-0" />
              {finalExam.pendingTests.length === 1
                ? "Se deschide după ce treci toate testele de nivel. Mai ai 1 test de trecut."
                : `Se deschide după ce treci toate testele de nivel. Mai ai ${finalExam.pendingTests.length} teste de trecut.`}
            </p>
          )}

          {finalExam.state === "available" && (
            <Link href="/examen/final" className={START_LINK_CLASSES}>
              Începe examenul final
              <ArrowRightIcon className="size-4" />
            </Link>
          )}

          {finalExam.state === "passed" && finalExam.bestScore !== null && (
            <p className="text-correct mt-3 font-semibold">
              Scor: {finalExam.bestScore}/{finalExam.bestTotal ?? finalExam.bestScore}
            </p>
          )}
        </Card>
      </section>
    </>
  );
}
