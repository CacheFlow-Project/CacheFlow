"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { markToolDone } from "@/backend/levels";
import Button from "@/components/Button";
import Card from "@/components/Card";
import FormAlert from "@/components/FormAlert";
import CompoundInterest from "./CompoundInterest";
import InflationSimulator from "./InflationSimulator";

type InvestmentToolsProps = { levelId: number };

// Instrumentele Nivelului 4: dobânda compusă (#18) și simulatorul de inflație (#19).
// Pasul Instrument se bifează abia după ce ambele au fost folosite (criteriu din #19).
export default function InvestmentTools({ levelId }: InvestmentToolsProps) {
  const router = useRouter();
  const [usedCompound, setUsedCompound] = useState(false);
  const [usedInflation, setUsedInflation] = useState(false);
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  const bothUsed = usedCompound && usedInflation;

  async function handleFinish() {
    setError("");
    setPending(true);
    try {
      await markToolDone(levelId);
      setDone(true);
      router.refresh();
    } catch {
      setError("Nu am putut salva progresul. Încearcă din nou.");
    }
    setPending(false);
  }

  return (
    <div className="flex flex-col gap-10">
      <section aria-labelledby="titlu-dobanda" className="flex flex-col gap-4">
        <div>
          <h2 id="titlu-dobanda" className="text-xl font-bold">
            Dobânda compusă: 18 vs. 30 de ani
          </h2>
          <p className="text-muted mt-1 text-sm">
            Compară cât strângi dacă începi să economisești la 18 ani față de 30 de ani.
          </p>
        </div>
        <CompoundInterest onCalculate={() => setUsedCompound(true)} />
      </section>

      <section aria-labelledby="titlu-inflatie" className="flex flex-col gap-4">
        <div>
          <h2 id="titlu-inflatie" className="text-xl font-bold">
            Simulatorul de inflație
          </h2>
          <p className="text-muted mt-1 text-sm">
            Vezi cât valorează o sumă peste câțiva ani din cauza inflației.
          </p>
        </div>
        <InflationSimulator onCalculate={() => setUsedInflation(true)} />
      </section>

      <Card className="flex flex-col gap-3">
        {error && <FormAlert message={error} />}
        {done ? (
          <>
            <p role="status" className="text-correct font-semibold">
              Progresul a fost salvat.
            </p>
            <Link
              href={`/nivel/${levelId}`}
              className="bg-primary text-primary-foreground hover:bg-primary/90 inline-flex min-h-12 items-center justify-center rounded-xl px-5 py-2 text-base font-semibold"
            >
              Înapoi la nivel
            </Link>
          </>
        ) : (
          <>
            {!bothUsed && (
              <p className="text-muted text-sm">
                Folosește ambele instrumente (apasă „Calculează” la fiecare) ca să poți marca pasul
                ca terminat.
              </p>
            )}
            <Button className="w-full" disabled={!bothUsed || pending} onClick={handleFinish}>
              {pending ? "Se salvează…" : "Am terminat"}
            </Button>
          </>
        )}
      </Card>
    </div>
  );
}
