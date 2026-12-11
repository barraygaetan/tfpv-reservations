import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { DEV, etatCompte } from '@/lib/compte';

// Contrôle d'accès de l'espace Transit Fruits, à chaque requête, côté serveur :
// - pas de session : page de connexion (pages) ou 401 (API) ;
// - compte inconnu ou désactivé : session fermée, refus ;
// - mot de passe provisoire : seule la page « Choisir mon mot de passe » et son API sont accessibles.
// Les routes API refont ces contrôles (lib/auth.ts) : le middleware n'est pas la seule barrière.

const CHOISIR = '/compte/choisir';

export async function middleware(request: NextRequest) {
  const chemin = request.nextUrl.pathname;
  const api = chemin.startsWith('/api/');
  let response = NextResponse.next({ request });

  // Recopie les cookies de session (renouvelés ou effacés) sur la réponse finale.
  const avecCookies = (r: NextResponse) => { response.cookies.getAll().forEach((c) => r.cookies.set(c)); return r; };
  const refuser = (status: 401 | 403, message: string, page: string) =>
    avecCookies(api
      ? NextResponse.json({ ok: false, message }, { status, headers: { 'Cache-Control': 'no-store' } })
      : NextResponse.redirect(new URL(page, request.url)));

  let email: string | null = null;
  let authId: string | null = null;
  let deconnecter: (() => Promise<unknown>) | null = null;

  if (DEV && request.cookies.get('dev_login')?.value === '1') email = process.env.DEV_LOGIN_EMAIL!;
  if (!email && process.env.NEXT_PUBLIC_SUPABASE_URL) {
    const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (list) => {
          list.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        }
      }
    });
    // getUser() interroge Supabase Auth : une session d'un compte bloqué ou supprimé est refusée.
    const { data } = await supabase.auth.getUser();
    email = data.user?.email ?? null;
    authId = data.user?.id ?? null;
    deconnecter = () => supabase.auth.signOut({ scope: 'local' });
  }

  if (!email) return refuser(401, 'Connexion requise.', '/login');

  const compte = await etatCompte(email, authId);
  if (!compte || !compte.actif) {
    await deconnecter?.().catch(() => undefined);
    return refuser(401, 'Connexion requise.', '/login?erreur=session');
  }

  if (compte.doit_changer_mdp) {
    if (chemin === CHOISIR || chemin.startsWith('/api/compte/')) return response;
    return refuser(403, 'Choisissez votre mot de passe avant de continuer.', CHOISIR);
  }
  if (chemin === CHOISIR) return avecCookies(NextResponse.redirect(new URL('/admin', request.url)));
  return response;
}

export const config = {
  runtime: 'nodejs',
  matcher: ['/admin/:path*', '/compte/:path*', '/api/admin/:path*', '/api/compte/:path*']
};
