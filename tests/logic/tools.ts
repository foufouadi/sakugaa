import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { deepStrictEqual } from 'node:assert';
import type { Database } from '../../server/env';

export const same = (got: unknown, wanted: unknown, what?: string) => deepStrictEqual(got, wanted, what && `${what}\n  attendu : ${JSON.stringify(wanted)}\n  obtenu :  ${JSON.stringify(got)}`);
export const wait = (ms: number) => new Promise(done => setTimeout(done, ms));
/** Nom d'un fichier de Sakugabooru. */
export const file = (n: number) => n.toString(16).padStart(32, '0');

/** Une base en mémoire qui répond comme celle de Cloudflare. */
export function memoryDatabase() {
    const sqlite = new DatabaseSync(':memory:');
    sqlite.exec('PRAGMA foreign_keys = ON');
    const statement = (sql: string, values: SQLInputValue[] = []) => ({
        bind: (...more: SQLInputValue[]) => statement(sql, more),
        first: async (column?: string) => { const row = sqlite.prepare(sql).get(...values) ?? null; return column && row ? row[column] : row; },
        all: async () => ({ results: sqlite.prepare(sql).all(...values) }),
        run: async () => ({ meta: { changes: Number(sqlite.prepare(sql).run(...values).changes) } }),
        now: () => (/^\s*(select|with)|returning/i.test(sql) ? { results: sqlite.prepare(sql).all(...values) } : { meta: { changes: Number(sqlite.prepare(sql).run(...values).changes) } }),
    });
    const db = { prepare: (sql: string) => statement(sql), batch: async (list: ReturnType<typeof statement>[]) => list.map(one => one.now()) } as unknown as Database;
    const value = (sql: string) => Object.values(sqlite.prepare(sql).get() ?? {})[0];
    return { sqlite, db, value };
}
