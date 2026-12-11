// Règles de mot de passe, partagées par le navigateur et le serveur.

export const MDP_MIN = 12;
export const MDP_MAX = 72; // limite de Supabase Auth (bcrypt)

// Sans caractères ambigus (0/O, 1/l/I) pour pouvoir le dicter au téléphone.
const MINUSCULES = 'abcdefghijkmnopqrstuvwxyz';
const MAJUSCULES = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const CHIFFRES = '23456789';
const SYMBOLES = '-_.!?@#%+=';

function tirage(n: number): number {
  // Tirage uniforme dans [0, n) sans biais de modulo.
  const max = Math.floor(0x100000000 / n) * n;
  const buf = new Uint32Array(1);
  do { globalThis.crypto.getRandomValues(buf); } while (buf[0] >= max);
  return buf[0] % n;
}

/** Mot de passe provisoire robuste : 16 caractères, au moins une minuscule, une majuscule, un chiffre et un symbole. */
export function genererMotDePasse(longueur = 16): string {
  const tous = MINUSCULES + MAJUSCULES + CHIFFRES + SYMBOLES;
  const c = [MINUSCULES, MAJUSCULES, CHIFFRES, SYMBOLES].map((s) => s[tirage(s.length)]);
  while (c.length < longueur) c.push(tous[tirage(tous.length)]);
  for (let i = c.length - 1; i > 0; i--) { const j = tirage(i + 1); [c[i], c[j]] = [c[j], c[i]]; }
  return c.join('');
}

/** Erreur à afficher, ou null si le mot de passe est acceptable. */
export function erreurMotDePasse(mdp: string): string | null {
  if (mdp.length < MDP_MIN) return `Le mot de passe doit faire au moins ${MDP_MIN} caractères.`;
  if (new TextEncoder().encode(mdp).length > MDP_MAX) return `Le mot de passe est trop long (${MDP_MAX} caractères au plus).`;
  if (/^\s|\s$/.test(mdp)) return 'Le mot de passe ne doit pas commencer ni finir par un espace.';
  return null;
}

/** Vérifie le nouveau mot de passe choisi par l'utilisateur et sa confirmation. */
export function erreurNouveauMotDePasse(nouveau: string, confirmation: string, email: string): string | null {
  const e = erreurMotDePasse(nouveau);
  if (e) return e;
  if (nouveau !== confirmation) return 'Les deux saisies ne sont pas identiques.';
  const local = email.split('@')[0].toLowerCase();
  if (local.length >= 4 && nouveau.toLowerCase().includes(local)) return 'Le mot de passe ne doit pas contenir votre e-mail.';
  return null;
}
