"use client";

import { type FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { markToolDone } from "@/backend/levels";
import Button from "@/components/Button";
import Card from "@/components/Card";
import FormAlert from "@/components/FormAlert";
import FormField from "@/components/FormField";
import {
  DEFAULT_MONTHLY_HOURS,
  exceedsMaximum,
  HOURS_PER_WORKDAY,
  validateWorkHours,
  type WorkHoursFields,
  type WorkHoursInput,
  workHours,
} from "@/lib/work-hours";

const numberFormat = new Intl.NumberFormat("ro-RO", { maximumFractionDigits: 1 });
const leiFormat = new Intl.NumberFormat("ro-RO", { maximumFractionDigits: 2 });

// În română: „1 oră”, „2 ore”, „20 de ore” („de” după numerele întregi care se termină
// în 20–99 sau în 00). Valorile cu zecimale se scriu fără „de”: „2,5 ore”.
function withUnit(value: number, one: string, many: string): string {
  const rounded = Math.round(value * 10) / 10;
  const text = numberFormat.format(rounded);
  if (rounded === 1) return `${text} ${one}`;
  const lastTwo = rounded % 100;
  const needsDe = Number.isInteger(rounded) && rounded !== 0 && (lastTwo === 0 || lastTwo >= 20);
  return needsDe ? `${text} de ${many}` : `${text} ${many}`;
}

// Salariul pornește gol: valoarea implicită (salariul minim net) trebuie confirmată de PO
// și nu există încă (vezi PR-ul #17). Orele pornesc cu 168, valoarea implicită din tichet.
const INITIAL_VALUES: Record<WorkHoursFields, string> = {
  price: "",
  salary: "",
  monthlyHours: String(DEFAULT_MONTHLY_HOURS),
};

type WorkHoursCalculatorProps = { levelId: number };

// Instrumentul Nivelului 3 (#17): câte ore și zile de muncă costă un obiect.
export default function WorkHoursCalculator({ levelId }: WorkHoursCalculatorProps) {
  const router = useRouter();
  const [values, setValues] = useState(INITIAL_VALUES);
  const [errors, setErrors] = useState<Partial<Record<WorkHoursFields, string>>>({});
  const [result, setResult] = useState<WorkHoursInput | null>(null);
  const [used, setUsed] = useState(false);
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);
  const [saveError, setSaveError] = useState("");

  function update(field: WorkHoursFields, value: string) {
    // Peste maxim nu lași valoarea să crească (ca la simulatorul de buget, #148): rămâne
    // valoarea de dinainte și apare imediat mesajul cu limita.
    if (exceedsMaximum(field, value)) {
      const limitError = validateWorkHours({ ...values, [field]: value }).errors[field];
      setErrors((previous) => ({ ...previous, [field]: limitError }));
      return;
    }
    setValues((previous) => ({ ...previous, [field]: value }));
    setErrors((previous) => ({ ...previous, [field]: undefined }));
    // Rezultatul vechi nu mai corespunde datelor schimbate; apare din nou la „Calculează”.
    setResult(null);
  }

  // Când ieși dintr-un câmp completat, îl verificăm imediat, fără să aștepți „Calculează”.
  // Mesajul pentru un câmp gol apare doar la „Calculează”.
  function check(field: WorkHoursFields) {
    if (!values[field].trim()) return;
    const fieldError = validateWorkHours(values).errors[field];
    setErrors((previous) => ({ ...previous, [field]: fieldError }));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validation = validateWorkHours(values);
    setErrors(validation.errors);
    setResult(validation.input);
    if (validation.input) setUsed(true);
  }

  async function handleFinish() {
    setSaveError("");
    setPending(true);
    try {
      await markToolDone(levelId);
      setDone(true);
      router.refresh();
    } catch {
      setSaveError("Nu am putut salva progresul. Încearcă din nou.");
    }
    setPending(false);
  }

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <h2 className="text-lg font-bold">Datele tale</h2>
        <p className="text-muted mt-1 text-sm">
          Scrie prețul unui obiect și salariul tău, ca să vezi câtă muncă înseamnă.
        </p>
        <form noValidate onSubmit={handleSubmit} className="mt-5 flex flex-col gap-4">
          <FormField
            id="ore-pret"
            label="Prețul obiectului"
            suffix="lei"
            hint="Cât costă ce vrei să cumperi."
            inputMode="decimal"
            autoComplete="off"
            value={values.price}
            error={errors.price}
            onChange={(event) => update("price", event.target.value)}
            onBlur={() => check("price")}
          />
          <FormField
            id="ore-salariu"
            label="Salariul net lunar"
            suffix="lei"
            hint="Suma care ajunge la tine în fiecare lună."
            inputMode="decimal"
            autoComplete="off"
            value={values.salary}
            error={errors.salary}
            onChange={(event) => update("salary", event.target.value)}
            onBlur={() => check("salary")}
          />
          <FormField
            id="ore-luna"
            label="Ore lucrate pe lună"
            suffix="ore"
            hint="168 de ore înseamnă 8 ore pe zi, 21 de zile."
            inputMode="numeric"
            autoComplete="off"
            value={values.monthlyHours}
            error={errors.monthlyHours}
            onChange={(event) => update("monthlyHours", event.target.value)}
            onBlur={() => check("monthlyHours")}
          />
          <Button type="submit" className="w-full">
            Calculează
          </Button>
        </form>
      </Card>

      {result && <WorkHoursResultCard input={result} />}

      <Card className="flex flex-col gap-3">
        {saveError && <FormAlert message={saveError} />}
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
            {!used && (
              <p className="text-muted text-sm">
                Folosește calculatorul (apasă „Calculează”) ca să poți marca pasul ca terminat.
              </p>
            )}
            <Button className="w-full" disabled={!used || pending} onClick={handleFinish}>
              {pending ? "Se salvează…" : "Am terminat"}
            </Button>
          </>
        )}
      </Card>
    </div>
  );
}

function WorkHoursResultCard({ input }: { input: WorkHoursInput }) {
  const { price, salary, monthlyHours } = input;
  const { hours, days } = workHours(price, salary, monthlyHours);
  const minutes = Math.round(hours * 60);
  // Sub o oră afișăm minutele, ca un obiect ieftin să nu apară drept „0 ore”.
  const mainText =
    hours >= 1
      ? withUnit(hours, "oră", "ore")
      : minutes >= 1
        ? withUnit(minutes, "minut", "minute")
        : "mai puțin de un minut";
  const daysText =
    days >= 1
      ? `Adică ${withUnit(days, "zi", "zile")} de muncă, de câte ${HOURS_PER_WORKDAY} ore.`
      : `Adică mai puțin de o zi de muncă (o zi are ${HOURS_PER_WORKDAY} ore).`;

  return (
    <section aria-labelledby="rezultat-ore" className="flex flex-col gap-4">
      <Card>
        <h2 id="rezultat-ore" className="text-muted text-sm font-semibold">
          {leiFormat.format(price)} lei înseamnă
        </h2>
        <p className="font-display mt-1 text-4xl font-extrabold tracking-tight wrap-anywhere">
          {mainText} de muncă
        </p>
        <p className="text-muted mt-2 text-sm">{daysText}</p>
      </Card>
    </section>
  );
}
