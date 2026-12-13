import type { InputHTMLAttributes } from "react";

type FormFieldProps = InputHTMLAttributes<HTMLInputElement> & {
  id: string;
  label: string;
  /** Mesajul de eroare afișat sub câmp; lipsă = câmpul e valid. */
  error?: string;
  /** Text scurt de ajutor sub câmp, afișat cât timp nu există o eroare. */
  hint?: string;
  /** Unitatea afișată în dreapta câmpului, ex. „lei”, „%”, „ani”. */
  suffix?: string;
};

// Câmp de formular cu etichetă și mesaj de eroare legat de input (accesibil).
export default function FormField({
  id,
  label,
  error,
  hint,
  suffix,
  className = "",
  ...props
}: FormFieldProps) {
  const errorId = `${id}-eroare`;
  const hintId = `${id}-ajutor`;
  const describedBy = error ? errorId : hint ? hintId : undefined;

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={`bg-background min-h-11 w-full rounded-lg border px-3 py-2 text-base ${suffix ? "pr-14" : ""} ${error ? "border-wrong" : "border-border"} ${className}`}
          {...props}
        />
        {suffix && (
          <span
            aria-hidden="true"
            className="text-muted pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm font-semibold"
          >
            {suffix}
          </span>
        )}
      </div>
      {error ? (
        <p id={errorId} className="text-wrong text-sm">
          {error}
        </p>
      ) : (
        hint && (
          <p id={hintId} className="text-muted text-sm">
            {hint}
          </p>
        )
      )}
    </div>
  );
}
