import { Pool } from 'pg';

// Un seul pool par instance serveur. Sur Vercel, utiliser l'URL du « Transaction pooler » Supabase (port 6543).
// Sans « server-only » pour pouvoir servir aussi au middleware (qui tourne côté serveur, en Node.js).
const globalForPg = globalThis as unknown as { pgPool?: Pool };

export function pool(): Pool {
  if (!globalForPg.pgPool) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error('DATABASE_URL manquant');
    globalForPg.pgPool = new Pool({
      connectionString: url,
      max: 5,
      ssl: /localhost|127\.0\.0\.1|\/tmp/.test(url) || url.includes('host=/') ? undefined : { rejectUnauthorized: false }
    });
  }
  return globalForPg.pgPool;
}
