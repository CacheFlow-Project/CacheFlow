"use server";

import { createClient } from "@/lib/supabase/server";
import {
  MIN_PASSWORD_LENGTH,
  validateEmail,
  validatePassword,
  validateUsername,
} from "@/lib/auth-validation";

type AuthResult = { success: true } | { success: false; error: string };

/**
 * La înregistrare, `signedIn` spune dacă Supabase a deschis deja sesiunea.
 * Cu confirmarea pe email oprită (decizie PO pentru MVP 1), utilizatorul e logat imediat.
 */
type SignUpResult = { success: true; signedIn: boolean } | { success: false; error: string };

const EMAIL_TAKEN = "Există deja un cont cu acest email.";
const USERNAME_TAKEN = "Numele de utilizator este deja folosit.";

/** Traduce mesajele de eroare Supabase în mesaje clare în română (pentru #53). */
function translateAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("invalid login credentials")) {
    return "Email sau parolă greșite.";
  }
  if (m.includes("already registered") || m.includes("already been registered")) {
    return EMAIL_TAKEN;
  }
  if (m.includes("password should be at least")) {
    return `Parola trebuie să aibă cel puțin ${MIN_PASSWORD_LENGTH} caractere.`;
  }
  // Triggerul din #45 creează rândul din `profiles`. Singura constrângere care îl poate
  // face să eșueze la înregistrare este numele de utilizator unic (`profiles.username`).
  if (m.includes("database error saving new user")) {
    return USERNAME_TAKEN;
  }
  if (m.includes("email not confirmed")) {
    return "Emailul nu a fost confirmat. Verifică-ți inboxul.";
  }
  if (m.includes("invalid email") || m.includes("unable to validate email")) {
    return "Adresa de email nu este validă.";
  }
  if (m.includes("rate limit") || m.includes("too many")) {
    return "Prea multe încercări. Încearcă din nou mai târziu.";
  }
  return "A apărut o eroare. Încearcă din nou.";
}

/**
 * Înregistrează un cont nou. Username-ul este trimis în metadata, de unde triggerul
 * din #45 creează rândul din `profiles`.
 */
export async function signUp(
  username: string,
  email: string,
  password: string,
): Promise<SignUpResult> {
  const cleanUsername = username.trim();
  const cleanEmail = email.trim();

  // Aceleași reguli ca în formular (lib/auth-validation.ts), verificate și pe server,
  // ca să nu poată fi ocolite trimițând cererea direct, fără formular.
  const validationError =
    validateUsername(cleanUsername) ?? validateEmail(cleanEmail) ?? validatePassword(password);
  if (validationError) {
    return { success: false, error: validationError };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: cleanEmail,
    password,
    options: { data: { username: cleanUsername } },
  });

  if (error) {
    return { success: false, error: translateAuthError(error.message) };
  }

  // Când confirmarea pe email e pornită, Supabase nu dă eroare pentru un email deja folosit,
  // ci întoarce un utilizator fără identități.
  if (data.user && data.user.identities?.length === 0) {
    return { success: false, error: EMAIL_TAKEN };
  }

  return { success: true, signedIn: data.session !== null };
}

/** Autentifică un utilizator existent. */
export async function signIn(email: string, password: string): Promise<AuthResult> {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    return { success: false, error: translateAuthError(error.message) };
  }
  return { success: true };
}

/** Deconectează utilizatorul curent. */
export async function signOut(): Promise<AuthResult> {
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut();

  if (error) {
    // Dacă sesiunea expirase deja, utilizatorul e oricum delogat: nu e o eroare pentru el.
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return { success: true };
    }
    return { success: false, error: translateAuthError(error.message) };
  }
  return { success: true };
}

/**
 * Întoarce utilizatorul curent din sesiune, sau `null` dacă nu e autentificat.
 * Folosită de celelalte acțiuni și de ecrane pentru a verifica sesiunea.
 */
export async function getCurrentUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}
