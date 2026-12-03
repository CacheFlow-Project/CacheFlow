import { Suspense, type ComponentType, type ReactNode, type SVGProps } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { getHomeSummary } from "@/backend/home";
import { getStudyTree } from "@/backend/levels";
import LoadingState from "@/components/LoadingState";
import ProgressBar from "@/components/ProgressBar";
import {
  ArrowRightIcon,
  BookIcon,
  CheckIcon,
  ClipboardCheckIcon,
  WalletIcon,
} from "@/components/icons";
import type { LevelSteps } from "@/lib/levels";

type Icon = ComponentType<SVGProps<SVGSVGElement>>;

const STEPS: { key: keyof LevelSteps; title: string; href: string; hint: string }[] = [
  { key: "lessons", title: "Lecții video", href: "/lectie", hint: "Urmează lecțiile video." },
  {
    key: "practice",
    title: "Exersare",
    href: "/chestionar",
    hint: "Ai văzut lecțiile. Urmează exersarea: răspunzi și vezi imediat explicația.",
  },
  {
    key: "tool",
    title: "Instrument",
    href: "/instrumente",
    hint: "Ai terminat exersarea. Urmează instrumentul, unde aplici ce ai învățat.",
  },
];

const incomeFormat = new Intl.NumberFormat("ro-RO", { style: "currency", currency: "RON" });

// Ecranul Acasă (#62): de aici alegi dacă înveți, dai un test sau îți faci bugetul.
// Datele vin din getHomeSummary (#75) și getStudyTree (#78), din progresul salvat.
export default function Home() {
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8 sm:py-12">
      <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl">Bun venit</h1>
      <Suspense fallback={<LoadingState label="Se încarcă progresul tău…" />}>
        <HomeContent />
      </Suspense>
    </main>
  );
}

async function HomeContent() {
  // Progresul e diferit pentru fiecare utilizator, deci se citește la fiecare cerere.
  await connection();
  const [summary, levels] = await Promise.all([getHomeSummary(), getStudyTree()]);

  const { studiedCount, totalLevels, testsPassedCount, finalExamAvailable, finalExamPassed } =
    summary;
  const current = levels.find((level) => level.state === "open");
  const currentNumber = current ? levels.indexOf(current) + 1 : null;
  const nextStep = current ? STEPS.find((step) => !current.steps[step.key]) : undefined;
  const testsLeft = totalLevels - testsPassedCount;

  return (
    <>
      <p className="text-muted mt-2">
        Ai studiat {studiedCount} din {totalLevels} niveluri.
      </p>

      {/* Linia nivelurilor, ca stațiile unei linii de metrou (doar pe ecrane mari). */}
      {levels.length > 0 && (
        <ol
          className="mt-8 hidden sm:grid"
          style={{ gridTemplateColumns: `repeat(${levels.length}, minmax(0, 1fr))` }}
        >
          {levels.map((level, index) => {
            const isCurrent = level.state === "open";
            return (
              <li key={level.id} className="relative">
                {index < levels.length - 1 && (
                  <span
                    aria-hidden="true"
                    className={`absolute top-4 right-0 left-9 border-t-2 ${level.state === "studied" ? "border-correct" : "border-border border-dashed"}`}
                  />
                )}
                <span
                  aria-hidden="true"
                  className={`font-display relative flex size-8 items-center justify-center rounded-full text-sm font-extrabold ${
                    level.state === "studied"
                      ? "bg-correct text-surface"
                      : isCurrent
                        ? "bg-here text-here-foreground ring-here/25 ring-4"
                        : "border-border bg-background text-locked border-2"
                  }`}
                >
                  {level.state === "studied" ? <CheckIcon className="size-4" /> : index + 1}
                </span>
                <p className="text-muted mt-3 text-xs">
                  Nivelul {index + 1}
                  {isCurrent && ", ești aici"}
                </p>
                <p className="text-sm font-bold">{level.name}</p>
              </li>
            );
          })}
        </ol>
      )}

      <div className="mt-8 grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        {current && nextStep && (
          <section className="border-border border-l-here bg-surface rounded-2xl border border-l-[6px] p-6 shadow-sm sm:p-8">
            <p className="text-muted text-sm">Nivelul {currentNumber}</p>
            <h2 className="mt-1 text-3xl font-extrabold tracking-tight">{current.name}</h2>
            <p className="mt-3 max-w-prose">{nextStep.hint}</p>
            <Link
              href={nextStep.href}
              className="bg-primary text-primary-foreground hover:bg-primary/90 mt-6 inline-flex min-h-12 items-center gap-2 rounded-xl px-6 font-semibold transition-all active:scale-[0.98]"
            >
              Continuă: {nextStep.title.toLowerCase()}
              <ArrowRightIcon className="size-4" />
            </Link>
          </section>
        )}

        <ul className="divide-border border-border bg-surface flex flex-col divide-y overflow-hidden rounded-2xl border shadow-sm">
          <SectionRow title="Studiu" Icon={BookIcon} href="/nivel">
            <span className="text-muted block text-sm">
              {currentNumber !== null
                ? `Nivelul ${currentNumber} din ${totalLevels}`
                : `Ai studiat toate cele ${totalLevels} niveluri`}
            </span>
            <ProgressBar
              className="mt-2"
              value={totalLevels > 0 ? (studiedCount / totalLevels) * 100 : 0}
              label={`Niveluri studiate: ${studiedCount} din ${totalLevels}`}
            />
          </SectionRow>

          <SectionRow title="Examen" Icon={ClipboardCheckIcon} href="/examen">
            <span className="text-muted block text-sm">
              {testsPassedCount === 1
                ? `1 test trecut din ${totalLevels}`
                : `${testsPassedCount} teste trecute din ${totalLevels}`}
            </span>
            <span className="text-muted block text-sm">
              {finalExamPassed
                ? "Examenul final: trecut"
                : finalExamAvailable
                  ? "Examenul final: disponibil"
                  : testsLeft === 1
                    ? "Examenul final: blocat, mai ai 1 test de trecut"
                    : `Examenul final: blocat, mai ai ${testsLeft} teste de trecut`}
            </span>
          </SectionRow>

          {/* „Bugetul meu” (#64) nu există încă, deci rândul nu duce nicăieri, ca în meniu. */}
          <SectionRow title="Bugetul meu" Icon={WalletIcon}>
            <span className="text-muted block text-sm">
              {summary.monthlyIncome !== null
                ? `Venitul lunii: ${incomeFormat.format(summary.monthlyIncome)}`
                : "Începe bugetul"}
            </span>
            <span className="text-muted block text-sm">În curând</span>
          </SectionRow>
        </ul>
      </div>
    </>
  );
}

function SectionRow({
  title,
  Icon,
  href,
  children,
}: {
  title: string;
  Icon: Icon;
  href?: string;
  children: ReactNode;
}) {
  const row = (
    <div className="flex items-center gap-4 p-4">
      <span className="bg-tint text-foreground flex size-10 shrink-0 items-center justify-center rounded-xl">
        <Icon className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <span className="block font-bold">{title}</span>
        {children}
      </div>
      {href && <ArrowRightIcon className="text-muted size-4 shrink-0" />}
    </div>
  );

  return (
    <li>
      {href ? (
        <Link href={href} className="hover:bg-tint block transition-colors">
          {row}
        </Link>
      ) : (
        <div aria-disabled="true" className="opacity-70">
          {row}
        </div>
      )}
    </li>
  );
}
