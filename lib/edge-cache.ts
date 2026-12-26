/**
 * Cache Cloudflare devant l'API et les images de Sakugabooru.
 * - Réponse fraîche : servie telle quelle.
 * - Réponse périmée : servie aussitôt, puis rafraîchie en arrière-plan. Si
 *   Sakugabooru est en panne, le site garde donc la dernière version connue.
 * - Le corps n'est jamais gardé en mémoire : un Worker n'a que 128 Mo.
 */
import { getCloudflareContext } from '@opennextjs/cloudflare';

const TIMEOUT_MS = 8_000;
/** Attente avant de réessayer, après une erreur. */
const RETRY_DELAYS_MS = [400, 1_200];
/** Sans réponse après ce temps, un autre essai part en plus : Sakugabooru répond d'habitude en 0,1 à 0,5 s. */
const SLOW_MS = 2_000;
/** Attente totale, tous essais compris : le visiteur attend. */
const GIVE_UP_MS = 10_000;
const STALE_SECONDS = 86_400;
const FRESH_UNTIL = 'X-Fresh-Until';

export function edgeCache(): Cache | null {
    return (globalThis as { caches?: CacheStorage & { default?: Cache } }).caches?.default ?? null;
}

export function runInBackground(task: Promise<unknown>) {
    const safe = task.catch(() => {});
    try {
        getCloudflareContext().ctx.waitUntil(safe);
    } catch {
        // Hors de Cloudflare : la promesse se termine d'elle-même.
    }
}

/** Le délai couvre l'attente de la réponse, pas la lecture du corps. */
export async function fetchWithTimeout(url: string, init: RequestInit = {}, timeout = TIMEOUT_MS): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
        return await fetch(url, { ...init, cache: 'no-store', signal: controller.signal });
    } finally {
        clearTimeout(timer);
    }
}

const shouldRetry = (response: Response) => response.status === 429 || response.status >= 500;

/**
 * Jusqu'à trois essais, le premier qui réussit gagne. Une connexion restée bloquée ne répondra
 * jamais : on n'attend pas sa fin pour réessayer, mais on la garde au cas où elle serait juste lente.
 */
export function fetchWithRetry(url: string, init?: RequestInit): Promise<Response> {
    return new Promise((resolve, reject) => {
        const running = new Set<AbortController>();
        let tries = 0;
        let done = false;
        let next: ReturnType<typeof setTimeout> | undefined;
        /** Réponse en erreur, rendue telle quelle si aucun essai ne fait mieux. */
        let refused: Response | undefined;

        const finish = (response: Response | undefined, error?: unknown) => {
            done = true;
            clearTimeout(next);
            clearTimeout(end);
            for (const controller of running) controller.abort();
            if (refused !== response) void refused?.body?.cancel().catch(() => {});
            if (response) resolve(response);
            else reject(error);
        };
        const plan = (delay: number) => {
            clearTimeout(next);
            if (tries <= RETRY_DELAYS_MS.length) next = setTimeout(attempt, delay);
        };
        const failed = (error?: unknown) => {
            const delay = RETRY_DELAYS_MS[tries - 1];
            if (delay !== undefined) plan(delay);
            else if (!running.size) finish(refused, error);
        };
        const attempt = () => {
            tries++;
            const controller = new AbortController();
            running.add(controller);
            plan(SLOW_MS);
            fetch(url, { ...init, cache: 'no-store', signal: controller.signal }).then(response => {
                running.delete(controller);
                if (done) return void response.body?.cancel().catch(() => {});
                if (!shouldRetry(response)) return finish(response);
                void refused?.body?.cancel().catch(() => {});
                refused = response;
                failed();
            }, (error: unknown) => {
                running.delete(controller);
                if (!done) failed(error);
            });
        };
        const end = setTimeout(() => finish(refused, new Error('The operation was aborted: no answer in time')), GIVE_UP_MS);
        attempt();
    });
}

function store(cache: Cache, url: string, response: Response, ttl: number) {
    return cache.put(url, new Response(response.body, {
        headers: {
            'Content-Type': response.headers.get('content-type') ?? 'application/octet-stream',
            'Cache-Control': `public, max-age=${ttl + STALE_SECONDS}`,
            [FRESH_UNTIL]: String(Date.now() + ttl * 1000),
        },
    }));
}

export async function cachedFetch(url: string, ttl: number, init?: RequestInit): Promise<Response> {
    const cache = edgeCache();
    const hit = await cache?.match(url).catch(() => undefined);
    if (cache && hit) {
        if (Date.now() > Number(hit.headers.get(FRESH_UNTIL) ?? 0)) {
            runInBackground(fetchWithRetry(url, init).then(res => res.ok ? store(cache, url, res, ttl) : undefined));
        }
        return hit;
    }

    const response = await fetchWithRetry(url, init);
    if (cache && response.ok) runInBackground(store(cache, url, response.clone(), ttl));
    return response;
}

/** Garde le résultat d'un calcul long, commun à tous les visiteurs d'une même ville. Une erreur n'est pas gardée. */
export async function remembered<T>(name: string, ttl: number, compute: () => Promise<T>): Promise<T> {
    const cache = edgeCache();
    const key = `https://sakugaa.com/__result/${encodeURIComponent(name)}`;
    const hit = await cache?.match(key).catch(() => undefined);
    if (hit) return hit.json() as Promise<T>;
    const result = await compute();
    if (cache) {
        const response = new Response(JSON.stringify(result), { headers: { 'Content-Type': 'application/json', 'Cache-Control': `public, max-age=${ttl}` } });
        runInBackground(cache.put(key, response));
    }
    return result;
}
