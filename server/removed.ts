/**
 * Liste des clips retirés (voir lib/removed.ts). Elle est dans la base et non dans le dépôt, qui est public.
 * Le bouton est sur la page du clip, et /admin permet de le remettre.
 */
import { excerptName, EXCERPT_WIDTHS } from '../lib/excerpt';
import { frameStoreKey, type FrameStore } from '../lib/frame-key';
import type { Removed } from '../lib/removed';
import { smallStoreKey } from '../lib/small-image';
import type { Database } from './env';
import { now } from './session';

const KEY = 'https://sakugaa.com/__removed';
const FRESH_UNTIL = 'X-Fresh-Until';
/** Un clip retiré disparaît donc partout en une minute ou deux. */
const FRESH_MS = 60_000;
/** Sans visite pendant ce temps, une ville relit la base avant de répondre. */
const KEEP_SECONDS = 3_600;
/** Base lente ou en panne : le site ne l'attend pas plus longtemps, et la redemande après une pause. */
const PATIENCE_MS = 1_500;
const PAUSE_MS = 10_000;

interface Row { id: number; file: string; at: number }
interface Context { waitUntil(task: Promise<unknown>): void }

const listOf = (rows: Row[]): Removed => ({
    clips: new Set(rows.map(row => row.id)),
    files: rows.map(row => row.file),
    version: rows.length ? `-${rows.length}-${Math.max(...rows.map(row => row.at))}` : '',
});
const NONE = listOf([]);

/** Gardée en mémoire : elle sert à chaque demande. */
let known: { list: Removed; until: number } | null = null;

const shared = () => (globalThis as unknown as { caches: { default: Cache } }).caches.default;

/** La table n'existe pas tant qu'aucun clip n'a été retiré. */
const rowsOf = <T>(db: Database, sql: string) => db.prepare(sql).all<T>().then(({ results }) => results, (error: unknown) => {
    if (/no such table/i.test(String(error))) return [];
    throw error;
});

async function read(db: Database): Promise<void> {
    const rows = await rowsOf<Row>(db, 'SELECT id, file, at FROM removed_clips');
    known = { list: listOf(rows), until: Date.now() + FRESH_MS };
    const headers = { 'Cache-Control': `public, max-age=${KEEP_SECONDS}`, [FRESH_UNTIL]: String(known.until) };
    await shared().put(KEY, new Response(JSON.stringify(rows), { headers })).catch(() => {});
}

export async function removedClips(db: Database | undefined, ctx: Context): Promise<Removed> {
    if (!db) return NONE;
    if (!known) {
        try {
            const copy = await shared().match(KEY);
            if (copy) known = { list: listOf(await copy.json() as Row[]), until: Number(copy.headers.get(FRESH_UNTIL)) };
        } catch { /* illisible : la base répondra */ }
    }
    if (known && Date.now() < known.until) return known.list;
    const reading = read(db).catch((error: unknown) => console.error('Clips retirés', error instanceof Error ? error.message : error));
    ctx.waitUntil(reading);
    // Périmée, elle sert encore pendant qu'on la relit. Une seule relecture à la fois.
    if (known) known.until = Date.now() + PAUSE_MS;
    else await Promise.race([reading, new Promise(resolve => setTimeout(resolve, PATIENCE_MS))]);
    known ??= { list: NONE, until: Date.now() + PAUSE_MS };
    return known.list;
}

export const listRemoved = (db: Database) => rowsOf<{ id: number; title: string; at: number }>(db, 'SELECT id, title, at FROM removed_clips ORDER BY at DESC');

/** « file » : le nom de son fichier, sans extension. */
export async function removeClip(db: Database, store: FrameStore | undefined, clip: { id: number; file: string; title: string }): Promise<void> {
    await db.prepare('CREATE TABLE IF NOT EXISTS removed_clips (id INTEGER PRIMARY KEY, file TEXT NOT NULL, title TEXT NOT NULL, at INTEGER NOT NULL)').run();
    await db.prepare('INSERT OR REPLACE INTO removed_clips (id, file, title, at) VALUES (?, ?, ?, ?)').bind(clip.id, clip.file, clip.title, now()).run();
    await read(db);
    if (store) await deleteCopies(store, clip.file);
}

export async function restoreClip(db: Database, id: number): Promise<void> {
    await db.prepare('DELETE FROM removed_clips WHERE id = ?').bind(id).run();
    await read(db);
}

/** Images et extraits fabriqués par le site : ils seront refaits si le clip revient. */
async function deleteCopies(store: FrameStore, file: string): Promise<void> {
    // Une vidéo a une image par instant montré : « xxx.mp4.jpg », « xxx.mp4@1.500.jpg »…
    const starts = [frameStoreKey(`${file}.mp4`).replace(/\.jpg$/, ''), smallStoreKey(file), ...EXCERPT_WIDTHS.map(width => excerptName(width, file))];
    for (const prefix of starts) {
        for (let more = true; more;) {
            const { objects, truncated } = await store.list({ prefix });
            if (objects.length) await store.delete(objects.map(({ key }) => key));
            more = truncated;
        }
    }
}
