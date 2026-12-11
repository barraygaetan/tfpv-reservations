// Formats de date et de créneau en français. Les dates circulent au format ISO (aaaa-mm-jj).
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

export function isoToDate(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}
const p2 = (n: number) => String(n).padStart(2, '0');

export function jourCourt(iso: string): string {
  const d = isoToDate(iso);
  return `${JOURS[d.getUTCDay()].slice(0, 3)}. ${p2(d.getUTCDate())}/${p2(d.getUTCMonth() + 1)}`;
}
export function jourComplet(iso: string): string {
  return `${jourCourt(iso)}/${isoToDate(iso).getUTCFullYear()}`;
}
export function jourLong(iso: string): string {
  const d = isoToDate(iso);
  const j = JOURS[d.getUTCDay()];
  return `${j.charAt(0).toUpperCase()}${j.slice(1)} ${d.getUTCDate()} ${MOIS[d.getUTCMonth()]}`;
}
export function creneauLabel(c: string): string {
  return c === 'PM' ? 'après-midi' : 'matin';
}
export function creneauCourt(iso: string, c: string): string {
  return `${jourCourt(iso)} · ${creneauLabel(c)}`;
}
/** Rang d'une demi-journée, identique au classeur maître et à la base. */
export function rang(iso: string, c: string): number {
  const days = Math.round((isoToDate(iso).getTime() - Date.UTC(1899, 11, 30)) / 86400000);
  return days * 10 + (c === 'PM' ? 2 : 1);
}
/** « 15/12/2026 » ou « 15/12/26 » -> « 2026-12-15 » ; null si invalide. */
export function frToIso(txt: string): string | null {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(txt.trim());
  if (!m) return null;
  const y = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
  const d = new Date(Date.UTC(y, Number(m[2]) - 1, Number(m[1])));
  if (d.getUTCMonth() !== Number(m[2]) - 1) return null;
  return `${y}-${p2(Number(m[2]))}-${p2(Number(m[1]))}`;
}
export function isoToFr(iso: string): string {
  const d = isoToDate(iso);
  return `${p2(d.getUTCDate())}/${p2(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
}
export function heureLimite(ts: string): string {
  // ts au format « aaaa-mm-jjThh:mm:ss » (heure locale Port-Vendres)
  const iso = ts.slice(0, 10);
  const hm = ts.slice(11, 16).replace(':', ' h ');
  return `${jourCourt(iso)} ${hm}`;
}
export function slugify(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}
/** Code article en fin de désignation : « ... HC (54) - BCB105 » -> « BCB105 » */
export function codeArticle(designation: string): string {
  const m = /-\s*([A-Z0-9]+)\s*$/.exec(designation.trim());
  return m ? m[1] : '';
}
export function plural(n: number, s: string, p = s + 's'): string {
  return `${n} ${n > 1 ? p : s}`;
}
/** Jour du mois et mois abrégé, pour les médaillons de date : { j: '14', m: 'déc.' } */
export function jourMois(iso: string): { j: string; m: string } {
  const d = isoToDate(iso);
  const m = MOIS[d.getUTCMonth()];
  return { j: String(d.getUTCDate()), m: m.length > 4 ? `${m.slice(0, m === 'juillet' ? 4 : 3)}.` : m };
}
