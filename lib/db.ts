import 'server-only';
import { Pool, type PoolClient, type QueryResultRow } from 'pg';

// Un seul pool par instance serveur. Sur Vercel, utiliser l'URL du « Transaction pooler » Supabase (port 6543).
const globalForPg = globalThis as unknown as { pgPool?: Pool };

function pool(): Pool {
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

export async function query<T extends QueryResultRow = QueryResultRow>(sql: string, params: unknown[] = []): Promise<T[]> {
  const res = await pool().query<T>(sql, params);
  return res.rows;
}

export async function one<T extends QueryResultRow = QueryResultRow>(sql: string, params: unknown[] = []): Promise<T | null> {
  const rows = await query<T>(sql, params);
  return rows[0] ?? null;
}

/** Appelle une fonction SQL qui renvoie du jsonb et renvoie l'objet JavaScript. */
export async function callJson<T = Record<string, unknown>>(fn: string, args: unknown[]): Promise<T> {
  const placeholders = args.map((_, i) => `$${i + 1}`).join(', ');
  const row = await one<{ r: T }>(`select ${fn}(${placeholders}) as r`, args);
  return row!.r;
}

/** Exécute fn dans une transaction (commit si tout passe, rollback sinon). */
export async function transaction<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const c = await pool().connect();
  try {
    await c.query('begin');
    const r = await fn(c);
    await c.query('commit');
    return r;
  } catch (e) {
    await c.query('rollback');
    throw e;
  } finally {
    c.release();
  }
}
