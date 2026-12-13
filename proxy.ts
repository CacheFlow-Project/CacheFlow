import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isPublicRoute } from "@/lib/public-routes";

/**
 * Proxy (fostul middleware, redenumit în Next.js 16). Reîmprospătează sesiunea
 * Supabase la fiecare request, ca utilizatorul să rămână logat după redeschiderea
 * aplicației.
 *
 * Protecția rutelor (#53): fără sesiune, orice ecran în afară de PUBLIC_ROUTES
 * trimite la /start.
 */
export async function proxy(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const isPublic = isPublicRoute(request.nextUrl.pathname);

  if (!url || !anonKey) {
    // În producție nu lăsăm ecranele protejate deschise când lipsește configurarea
    // Supabase: fără ea nu putem verifica sesiunea.
    if (process.env.NODE_ENV === "production" && !isPublic) {
      return redirectTo(request, NextResponse.next({ request }), "/start");
    }
    // În dezvoltare aplicația pornește și fără `.env.local`.
    return NextResponse.next({ request });
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
      },
    },
  });

  // IMPORTANT: nu pune cod între crearea clientului și getUser() (reîmprospătarea sesiunii).
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Apelurile de Server Actions (header-ul Next-Action) nu se redirecționează: un redirect
  // aici ar strica răspunsul așteptat de formular. Funcțiile din backend/ verifică
  // singure sesiunea.
  if (request.headers.has("next-action")) {
    return response;
  }

  // Fără sesiune, ecranele protejate trimit la ecranul de start (Am cont / Sunt nou).
  if (!user && !isPublic) {
    return redirectTo(request, response, "/start");
  }

  // Cine e deja logat nu mai are ce căuta pe start / login / înregistrare.
  if (user && isPublic) {
    return redirectTo(request, response, "/");
  }

  return response;
}

/**
 * Redirecționează păstrând cookie-urile de sesiune pe care getUser() tocmai le-a
 * reîmprospătat. Fără ele, un utilizator cu tokenul expirat ar fi delogat aleatoriu.
 */
function redirectTo(request: NextRequest, response: NextResponse, pathname: string) {
  const redirectUrl = request.nextUrl.clone();
  redirectUrl.pathname = pathname;
  const redirect = NextResponse.redirect(redirectUrl);
  response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
  return redirect;
}

export const config = {
  // Proxy rulează pe toate rutele, mai puțin fișierele statice și imaginile.
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
