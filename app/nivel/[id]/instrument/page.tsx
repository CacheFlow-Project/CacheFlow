import { Suspense } from "react";
import BudgetSimulator from "@/app/instrumente/BudgetSimulator";
import Card from "@/components/Card";
import LoadingState from "@/components/LoadingState";
import { LEVELS } from "@/lib/levels";
import OpenLevel from "../OpenLevel";

type InstrumentPageProps = { params: Promise<{ id: string }> };

// Simulatorul de buget (#15) e instrumentul Nivelului 1. Celelalte vin în #16–#19.
const BUDGET_LEVEL = 1;

// Doar adresele cunoscute la build (bara de sus are nevoie de ele); starea vine de pe server.
export function generateStaticParams() {
  return LEVELS.map((level) => ({ id: String(level.id) }));
}

export default function InstrumentPage({ params }: InstrumentPageProps) {
  return (
    <main className="mx-auto w-full max-w-md px-4 py-8">
      <Suspense fallback={<LoadingState />}>
        <OpenLevel params={params}>
          {(level) =>
            level.id === BUDGET_LEVEL ? (
              <>
                <h1 className="mt-2 text-2xl font-bold">Simulatorul de buget lunar</h1>
                <p className="text-muted mt-2 text-sm">
                  Completează venitul și cheltuielile ca să vezi dacă îți ajung banii.
                </p>
                <div className="mt-6">
                  <BudgetSimulator levelId={level.id} />
                </div>
              </>
            ) : (
              <>
                <h1 className="mt-2 text-2xl font-bold">Instrument – Nivelul {level.id}</h1>
                <Card className="mt-6">
                  <p>Instrumentul acestui nivel nu este încă disponibil.</p>
                </Card>
              </>
            )
          }
        </OpenLevel>
      </Suspense>
    </main>
  );
}
