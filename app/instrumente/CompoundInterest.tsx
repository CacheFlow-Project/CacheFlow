"use client";

import { type FormEvent, useState } from "react";
import Button from "@/components/Button";
import Card from "@/components/Card";
import FormField from "@/components/FormField";
import {
  type CompoundFields,
  type CompoundInput,
  EARLY_START_AGE,
  exceedsMaximum,
  futureValue,
  growthByAge,
  LATE_START_AGE,
  totalDeposited,
  validateCompound,
} from "@/lib/compound-interest";

const leiFormat = new Intl.NumberFormat("ro-RO", { maximumFractionDigits: 0 });

function formatLei(value: number): string {
  return `${leiFormat.format(value)} lei`;
}

// Toate câmpurile pornesc goale (decizia PO din review-ul PR-ului #165).
const INITIAL_VALUES: Record<CompoundFields, string> = {
  monthly: "",
  rate: "",
  endAge: "",
};

type CompoundInterestProps = {
  /** Se apelează după un calcul reușit (pentru butonul „Am terminat” al nivelului, #19). */
  onCalculate?: () => void;
};

// Instrumentul Nivelului 4 (#18): cât strângi dacă începi să economisești la 18 față de 30 de ani.
export default function CompoundInterest({ onCalculate }: CompoundInterestProps) {
  const [values, setValues] = useState(INITIAL_VALUES);
  const [errors, setErrors] = useState<Partial<Record<CompoundFields, string>>>({});
  const [result, setResult] = useState<CompoundInput | null>(null);

  function update(field: CompoundFields, value: string) {
    // Peste maxim nu lași valoarea să crească (ca la simulatorul de buget, #148): rămâne
    // valoarea de dinainte și apare imediat mesajul cu limita.
    if (exceedsMaximum(field, value)) {
      const limitError = validateCompound({ ...values, [field]: value }).errors[field];
      setErrors((previous) => ({ ...previous, [field]: limitError }));
      return;
    }
    setValues((previous) => ({ ...previous, [field]: value }));
    setErrors((previous) => ({ ...previous, [field]: undefined }));
    // Rezultatul vechi nu mai corespunde datelor schimbate; apare din nou la „Calculează”.
    setResult(null);
  }

  // Când ieși dintr-un câmp completat, îl verificăm imediat, fără să aștepți „Calculează”.
  // Nu verificăm la fiecare tastă: „6” din „65” ar arăta o eroare înainte să termini de scris.
  // Mesajul pentru un câmp gol apare doar la „Calculează”.
  function check(field: CompoundFields) {
    if (!values[field].trim()) return;
    const fieldError = validateCompound(values).errors[field];
    setErrors((previous) => ({ ...previous, [field]: fieldError }));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validation = validateCompound(values);
    setErrors(validation.errors);
    setResult(validation.input);
    if (validation.input) onCalculate?.();
  }

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <h3 className="text-lg font-bold">Datele tale</h3>
        <p className="text-muted mt-1 text-sm">
          Compară două persoane care pun deoparte aceeași sumă în fiecare lună: una începe la{" "}
          {EARLY_START_AGE} ani, cealaltă la {LATE_START_AGE}.
        </p>
        <form noValidate onSubmit={handleSubmit} className="mt-5 flex flex-col gap-4">
          <FormField
            id="suma-lunara"
            label="Suma pusă deoparte lunar"
            suffix="lei"
            hint="Cât economisești în fiecare lună."
            inputMode="decimal"
            autoComplete="off"
            value={values.monthly}
            error={errors.monthly}
            onChange={(event) => update("monthly", event.target.value)}
            onBlur={() => check("monthly")}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              id="dobanda"
              label="Dobânda anuală"
              suffix="%"
              hint="Procentul primit pe an."
              inputMode="decimal"
              autoComplete="off"
              value={values.rate}
              error={errors.rate}
              onChange={(event) => update("rate", event.target.value)}
              onBlur={() => check("rate")}
            />
            <FormField
              id="varsta-final"
              label="Vârsta de final"
              suffix="ani"
              hint="Până când economisești."
              inputMode="numeric"
              autoComplete="off"
              value={values.endAge}
              error={errors.endAge}
              onChange={(event) => update("endAge", event.target.value)}
              onBlur={() => check("endAge")}
            />
          </div>
          <Button type="submit" className="w-full">
            Calculează
          </Button>
        </form>
      </Card>

      {result && <CompoundResult input={result} />}
    </div>
  );
}

function CompoundResult({ input }: { input: CompoundInput }) {
  const { monthly, annualRate, endAge } = input;
  const early = futureValue(monthly, annualRate, (endAge - EARLY_START_AGE) * 12);
  const late = futureValue(monthly, annualRate, (endAge - LATE_START_AGE) * 12);
  const depositedEarly = totalDeposited(monthly, EARLY_START_AGE, endAge);
  const depositedLate = totalDeposited(monthly, LATE_START_AGE, endAge);

  return (
    <section aria-labelledby="rezultat-dobanda" className="flex flex-col gap-4">
      <Card>
        <h3 id="rezultat-dobanda" className="text-muted text-sm font-semibold">
          Diferența la {endAge} de ani
        </h3>
        <p className="font-display mt-1 text-4xl font-extrabold tracking-tight break-all">
          {formatLei(early - late)}
        </p>
        <p className="text-muted mt-2 text-sm">
          Atât ai în plus la final dacă începi la {EARLY_START_AGE} ani în loc de {LATE_START_AGE}.
        </p>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <p className="text-correct text-sm font-semibold">Începi la {EARLY_START_AGE} ani</p>
          <p className="mt-1 text-2xl font-bold break-all">{formatLei(early)}</p>
          <p className="text-muted mt-1 text-sm">Din buzunar: {formatLei(depositedEarly)}</p>
        </Card>
        <Card>
          <p className="text-sm font-semibold">Începi la {LATE_START_AGE} de ani</p>
          <p className="mt-1 text-2xl font-bold break-all">{formatLei(late)}</p>
          <p className="text-muted mt-1 text-sm">Din buzunar: {formatLei(depositedLate)}</p>
        </Card>
      </div>

      <Card>
        <GrowthChart monthly={monthly} annualRate={annualRate} endAge={endAge} />
      </Card>
    </section>
  );
}

// Dimensiunile graficului, în unitățile din viewBox (se scalează la lățimea ecranului).
const WIDTH = 320;
const HEIGHT = 200;
const PADDING = { top: 12, right: 12, bottom: 28, left: 12 };

function GrowthChart({ monthly, annualRate, endAge }: CompoundInput) {
  const points = growthByAge(monthly, annualRate, endAge);
  const maxValue = Math.max(...points.map((point) => point.early), 1);
  const span = endAge - EARLY_START_AGE;

  const x = (age: number) =>
    PADDING.left + ((age - EARLY_START_AGE) / span) * (WIDTH - PADDING.left - PADDING.right);
  const y = (value: number) =>
    HEIGHT - PADDING.bottom - (value / maxValue) * (HEIGHT - PADDING.top - PADDING.bottom);

  const earlyLine = points.map((point) => `${x(point.age)},${y(point.early)}`).join(" ");
  const lateLine = points
    .filter((point) => point.age >= LATE_START_AGE)
    .map((point) => `${x(point.age)},${y(point.late)}`)
    .join(" ");
  const last = points[points.length - 1];
  // Eticheta de 30 de ani se ascunde când ar fi prea aproape de cea de final.
  const axisAges =
    endAge - LATE_START_AGE >= 8
      ? [EARLY_START_AGE, LATE_START_AGE, endAge]
      : [EARLY_START_AGE, endAge];

  return (
    <figure>
      <figcaption className="font-semibold">Cum cresc economiile în timp</figcaption>
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label={`La ${endAge} de ani: începând de la ${EARLY_START_AGE} ani ai ${formatLei(last.early)}, începând de la ${LATE_START_AGE} de ani ai ${formatLei(last.late)}.`}
        className="mt-3 w-full"
      >
        <line
          x1={PADDING.left}
          x2={WIDTH - PADDING.right}
          y1={HEIGHT - PADDING.bottom}
          y2={HEIGHT - PADDING.bottom}
          className="stroke-border"
          strokeWidth={1}
        />
        <polyline
          points={earlyLine}
          fill="none"
          className="stroke-correct"
          strokeWidth={3}
          strokeLinejoin="round"
        />
        <polyline
          points={lateLine}
          fill="none"
          className="stroke-primary"
          strokeWidth={3}
          strokeDasharray="6 4"
          strokeLinejoin="round"
        />
        {axisAges.map((age) => (
          <text
            key={age}
            x={x(age)}
            y={HEIGHT - 8}
            textAnchor={age === EARLY_START_AGE ? "start" : age === endAge ? "end" : "middle"}
            className="fill-muted text-[11px]"
          >
            {age < 20 ? `${age} ani` : `${age} de ani`}
          </text>
        ))}
      </svg>
      <ul className="mt-3 flex flex-col gap-1 text-sm">
        <li className="flex items-center gap-2">
          <span aria-hidden="true" className="border-correct w-6 border-t-[3px]" />
          Începi la {EARLY_START_AGE} ani
        </li>
        <li className="flex items-center gap-2">
          <span aria-hidden="true" className="border-primary w-6 border-t-[3px] border-dashed" />
          Începi la {LATE_START_AGE} de ani
        </li>
      </ul>
    </figure>
  );
}
