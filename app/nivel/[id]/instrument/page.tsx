import { Suspense } from "react";
import BudgetSimulator from "@/app/instrumente/BudgetSimulator";
import InvestmentTools from "@/app/instrumente/InvestmentTools";
import Card from "@/components/Card";
import LoadingState from "@/components/LoadingState";
import WorkHoursCalculator from "@/app/instrumente/WorkHoursCalculator";
import { LEVELS } from "@/lib/levels";
import OpenLevel from "../OpenLevel";

type InstrumentPageProps = { params: Promise<{ id: string }> };

// Simulatorul de buget (#15) e instrumentul Nivelului 1, iar dobânda compusă (#18) și
// simulatorul de inflație (#19) sunt ale Nivelului 4. Celelalte vin în #16 și #17.
const BUDGET_LEVEL = 1;
const INVESTMENT_LEVEL = 4;
// Calculatorul „câte ore de muncă costă” (#17) e instrumentul Nivelului 3.
const WORK_HOURS_LEVEL = 3;

// Doar adresele cunoscute la build (bara de sus are nevoie de ele); starea vine de pe server.
export function generateStaticParams() {
  return LEVELS.map((level) => ({ id: String(level.id) }));
}

export default function InstrumentPage({ params }: InstrumentPageProps) {
  return (
    <main className="mx-auto w-full max-w-md px-4 py-8">
      <Suspense fallback={<LoadingState />}>
        <OpenLevel params={params}>
          {(level) => {
            if (level.id === BUDGET_LEVEL) {
              return (
                <>
                  <h1 className="mt-2 text-2xl font-bold">Simulatorul de buget lunar</h1>
                  <p className="text-muted mt-2 text-sm">
                    Completează venitul și cheltuielile ca să vezi dacă îți ajung banii.
                  </p>
                  <div className="mt-6">
                    <BudgetSimulator levelId={level.id} />
                  </div>
                </>
              );
            }
            if (level.id === WORK_HOURS_LEVEL) {
              return (
                <>
                  <h1 className="mt-2 text-2xl font-bold">Câte ore de muncă costă?</h1>
                  <p className="text-muted mt-2 text-sm">
                    Vezi câte ore și zile trebuie să muncești ca să-ți permiți un obiect.
                  </p>
                  <div className="mt-6">
                    <WorkHoursCalculator levelId={level.id} />
                  </div>
                </>
              );
            }
            if (level.id === INVESTMENT_LEVEL) {
              return (
                <>
                  <h1 className="mt-2 text-2xl font-bold">Dobânda și inflația</h1>
                  <p className="text-muted mt-2 text-sm">
                    Folosește ambele instrumente, apoi marchează pasul ca terminat.
                  </p>
                  <div className="mt-6">
                    <InvestmentTools levelId={level.id} />
                  </div>
                </>
              );
            }
            return (
              <>
                <h1 className="mt-2 text-2xl font-bold">Instrument – Nivelul {level.id}</h1>
                <Card className="mt-6">
                  <p>Instrumentul acestui nivel nu este încă disponibil.</p>
                </Card>
              </>
            );
          }}
        </OpenLevel>
      </Suspense>
    </main>
  );
}
