import 'server-only';
import type { PoolClient, QueryResultRow } from 'pg';
import { pool } from './pool';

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
