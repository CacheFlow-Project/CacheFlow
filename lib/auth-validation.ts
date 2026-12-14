// Validările formularelor de cont (#53). Rulează în browser, înainte de trimitere,
// și din nou pe server, în backend/auth.ts, ca regulile să nu poată fi ocolite.

export const MIN_PASSWORD_LENGTH = 8;
export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 20;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Decizie PO: litere fără diacritice, cifre, „_” și „.”.
const USERNAME_PATTERN = /^[A-Za-z0-9_.]+$/;

export type FieldErrors<T extends string> = Partial<Record<T, string>>;

export function validateEmail(email: string): string | undefined {
  if (!email.trim()) return "Scrie adresa de email.";
  if (!EMAIL_PATTERN.test(email.trim())) return "Adresa de email nu este validă.";
  return undefined;
}

export function validateUsername(username: string): string | undefined {
  const value = username.trim();
  if (!value) return "Scrie un nume de utilizator.";
  if (value.length < USERNAME_MIN_LENGTH || value.length > USERNAME_MAX_LENGTH) {
    return `Numele de utilizator trebuie să aibă între ${USERNAME_MIN_LENGTH} și ${USERNAME_MAX_LENGTH} de caractere.`;
  }
  if (!USERNAME_PATTERN.test(value)) {
    return "Folosește doar litere fără diacritice, cifre, „_” și „.”.";
  }
  return undefined;
}

export function validatePassword(password: string): string | undefined {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Parola trebuie să aibă cel puțin ${MIN_PASSWORD_LENGTH} caractere.`;
  }
  return undefined;
}

export type LoginFields = "email" | "password";

export function validateLogin(values: Record<LoginFields, string>): FieldErrors<LoginFields> {
  const errors: FieldErrors<LoginFields> = {};
  const emailError = validateEmail(values.email);
  if (emailError) errors.email = emailError;
  if (!values.password) errors.password = "Scrie parola.";
  return errors;
}

export type RegisterFields = "username" | "email" | "password" | "confirmPassword";

export function validateRegister(
  values: Record<RegisterFields, string>,
): FieldErrors<RegisterFields> {
  const errors: FieldErrors<RegisterFields> = {};
  const usernameError = validateUsername(values.username);
  if (usernameError) errors.username = usernameError;
  const emailError = validateEmail(values.email);
  if (emailError) errors.email = emailError;
  const passwordError = validatePassword(values.password);
  if (passwordError) errors.password = passwordError;
  if (!values.confirmPassword) {
    errors.confirmPassword = "Scrie parola încă o dată.";
  } else if (values.confirmPassword !== values.password) {
    errors.confirmPassword = "Parolele nu coincid.";
  }
  return errors;
}

/** Mesaj pentru cazul în care serverul nu poate fi contactat (fără conexiune). */
export const NETWORK_ERROR =
  "Nu s-a putut contacta serverul. Verifică conexiunea la internet și încearcă din nou.";
