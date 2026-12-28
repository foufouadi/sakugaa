/**
 * Petite liste lue dans la base et nécessaire à chaque demande : gardée en mémoire et dans le cache de la ville,
 * elle est relue toutes les minutes. Un changement se voit donc partout en une minute ou deux.
 */
import type { Database } from './env';

const FRESH_UNTIL = 'X-Fresh-Until';
const FRESH_MS = 60_000;
/** Sans visite pendant ce temps, une ville relit la base avant de répondre. */
const KEEP_SECONDS = 3_600;
/** Base lente ou en panne : le site ne l'attend pas plus longtemps, et la redemande après une pause. */
const PATIENCE_MS = 1_500;
const PAUSE_MS = 10_000;

export interface Context { waitUntil(task: Promise<unknown>): void }
interface Source<Row, List> {
    /** Son nom dans le cache, et dans le journal en cas d'erreur. */
    key: string;
    name: string;
    read(db: Database): Promise<Row[]>;
    toList(rows: Row[]): List;
}

const shared = () => (globalThis as unknown as { caches: { default: Cache } }).caches.default;

/** Une table créée au premier besoin peut ne pas exister encore : elle est alors vide. */
export function orNone<T>(rows: Promise<T[]>): Promise<T[]> {
    return rows.catch((error: unknown) => {
        if (/no such table/i.test(String(error))) return [];
        throw error;
    });
}

export function keptList<Row, List>({ key, name, read, toList }: Source<Row, List>) {
    const none = toList([]);
    /** Gardée en mémoire : elle sert à chaque demande. */
    let known: { list: List; until: number } | null = null;

    /** À appeler après un changement : cette ville le voit tout de suite. */
    async function refresh(db: Database): Promise<void> {
        const rows = await read(db);
        known = { list: toList(rows), until: Date.now() + FRESH_MS };
        const headers = { 'Cache-Control': `public, max-age=${KEEP_SECONDS}`, [FRESH_UNTIL]: String(known.until) };
        await shared().put(key, new Response(JSON.stringify(rows), { headers })).catch(() => {});
    }

    async function current(db: Database | undefined, ctx: Context): Promise<List> {
        if (!db) return none;
        if (!known) {
            try {
                const copy = await shared().match(key);
                if (copy) known = { list: toList(await copy.json() as Row[]), until: Number(copy.headers.get(FRESH_UNTIL)) };
            } catch { /* illisible : la base répondra */ }
        }
        if (known && Date.now() < known.until) return known.list;
        const reading = refresh(db).catch((error: unknown) => console.error(name, error instanceof Error ? error.message : error));
        ctx.waitUntil(reading);
        // Périmée, elle sert encore pendant qu'on la relit. Une seule relecture à la fois.
        if (known) known.until = Date.now() + PAUSE_MS;
        else await Promise.race([reading, new Promise(resolve => setTimeout(resolve, PATIENCE_MS))]);
        known ??= { list: none, until: Date.now() + PAUSE_MS };
        return known.list;
    }

    return { current, refresh };
}
