import 'server-only';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';

/** Client Supabase lié aux cookies de session (connexion des utilisateurs Transit Fruits). */
export async function supabaseServeur() {
  const store = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try { list.forEach(({ name, value, options }) => store.set(name, value, options)); } catch { /* appel depuis un composant serveur */ }
      }
    }
  });
}

/** Client sans cookies : sert à vérifier un mot de passe sans toucher à la session du navigateur. */
export function supabaseSansSession() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
  });
}

/**
 * Client d'administration des comptes (création, mot de passe, blocage).
 * Clé service_role : lue uniquement côté serveur, par les routes app/api/**, jamais envoyée au navigateur.
 */
export function supabaseAdmin() {
  const cle = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!cle) throw new CleManquante();
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, cle, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
  });
}

export class CleManquante extends Error {
  constructor() { super('SUPABASE_SERVICE_ROLE_KEY manquante'); }
}
