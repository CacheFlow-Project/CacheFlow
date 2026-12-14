"use client";

import { type FormEvent, useState } from "react";
import Button from "@/components/Button";
import Card from "@/components/Card";
import FormField from "@/components/FormField";
import {
  exceedsMaximum,
  type InflationFields,
  type InflationInput,
  inflationResult,
  validateInflation,
} from "@/lib/inflation";

const leiFormat = new Intl.NumberFormat("ro-RO", { maximumFractionDigits: 2 });
const percentFormat = new Intl.NumberFormat("ro-RO", { maximumFractionDigits: 1 });

function formatLei(value: number): string {
  return `${leiFormat.format(value)} lei`;
}

// „1 an”, „5 ani”, „20 de ani” (în română, de la 20 în sus se spune „de ani”).
function formatYears(years: number): string {
  if (years === 1) return "1 an";
  return years < 20 ? `${years} ani` : `${years} de ani`;
}

// Toate câmpurile pornesc goale, ca la dobânda compusă (decizia PO din review-ul PR-ului #165).
const INITIAL_VALUES: Record<InflationFields, string> = {
  amount: "",
  years: "",
  rate: "",
};

type InflationSimulatorProps = {
  /** Se apelează după un calcul reușit (pentru butonul „Am terminat” al nivelului). */
  onCalculate?: () => void;
};

// Instrumentul Nivelului 4 (#19): cât valorează o sumă peste câțiva ani din cauza inflației.
export default function InflationSimulator({ onCalculate }: InflationSimulatorProps) {
  const [values, setValues] = useState(INITIAL_VALUES);
  const [errors, setErrors] = useState<Partial<Record<InflationFields, string>>>({});
  const [result, setResult] = useState<InflationInput | null>(null);

  function update(field: InflationFields, value: string) {
    // Peste maxim nu lași valoarea să crească (ca la simulatorul de buget, #148): rămâne
    // valoarea de dinainte și apare imediat mesajul cu limita.
    if (exceedsMaximum(field, value)) {
      const limitError = validateInflation({ ...values, [field]: value }).errors[field];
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
  function check(field: InflationFields) {
    if (!values[field].trim()) return;
    const fieldError = validateInflation(values).errors[field];
    setErrors((previous) => ({ ...previous, [field]: fieldError }));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validation = validateInflation(values);
    setErrors(validation.errors);
    setResult(validation.input);
    if (validation.input) onCalculate?.();
  }

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <h3 className="text-lg font-bold">Datele tale</h3>
        <p className="text-muted mt-1 text-sm">
          Vezi cât poți cumpăra peste câțiva ani cu o sumă de azi, dacă prețurile cresc în fiecare
          an.
        </p>
        <form noValidate onSubmit={handleSubmit} className="mt-5 flex flex-col gap-4">
          <FormField
            id="inflatie-suma"
            label="Suma"
            suffix="lei"
            hint="Suma pe care o ai azi."
            inputMode="decimal"
            autoComplete="off"
            value={values.amount}
            error={errors.amount}
            onChange={(event) => update("amount", event.target.value)}
            onBlur={() => check("amount")}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              id="inflatie-ani"
              label="Numărul de ani"
              suffix="ani"
              hint="De exemplu 5 sau 10."
              inputMode="numeric"
              autoComplete="off"
              value={values.years}
              error={errors.years}
              onChange={(event) => update("years", event.target.value)}
              onBlur={() => check("years")}
            />
            <FormField
              id="inflatie-rata"
              label="Rata medie a inflației"
              suffix="%"
              hint="Cât cresc prețurile pe an."
              inputMode="decimal"
              autoComplete="off"
              value={values.rate}
              error={errors.rate}
              onChange={(event) => update("rate", event.target.value)}
              onBlur={() => check("rate")}
            />
          </div>
          <Button type="submit" className="w-full">
            Calculează
          </Button>
        </form>
      </Card>

      {result && <InflationResultCard input={result} />}
    </div>
  );
}

function InflationResultCard({ input }: { input: InflationInput }) {
  const { amount, years, annualRate } = input;
  const { purchasingPower, lostLei, lostPercent } = inflationResult(amount, annualRate, years);

  return (
    <section aria-labelledby="rezultat-inflatie" className="flex flex-col gap-4">
      <Card>
        <h3 id="rezultat-inflatie" className="text-muted text-sm font-semibold">
          Puterea de cumpărare peste {formatYears(years)}
        </h3>
        <p className="font-display mt-1 text-4xl font-extrabold tracking-tight break-all">
          {formatLei(purchasingPower)}
        </p>
        <p className="text-muted mt-2 text-sm">
          Cu {formatLei(amount)} vei putea cumpăra atunci cât cumperi azi cu{" "}
          {formatLei(purchasingPower)}.
        </p>
      </Card>

      <Card>
        <p className="text-wrong text-sm font-semibold">Cât se „pierde” din cauza inflației</p>
        <p className="mt-1 text-2xl font-bold break-all">{formatLei(lostLei)}</p>
        <p className="text-muted mt-1 text-sm">
          Adică {percentFormat.format(lostPercent)}% din sumă.
        </p>
      </Card>
    </section>
  );
}
