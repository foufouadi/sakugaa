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
/** Pause après un « trop de demandes » (429) qui ne dit pas combien de temps attendre, et la plus longue acceptée. */
const PAUSE_MS = 2_500;
const MAX_PAUSE_MS = 60_000;
/** Une pause plus courte que ça est attendue ; une plus longue, et on renonce tout de suite. */
const PATIENCE_MS = 3_000;
/** Adresses différentes en panne, sans une seule réussite entre elles, avant de faire une pause : une erreur isolée ne bloque personne. */
const FAILURES = 3;
/** Cette pause-là double tant que Sakugabooru ne va pas mieux, jusqu'à : */
const MAX_FAILURE_PAUSE_MS = 30_000;
/** Pause finie, un seul essai part. Les autres attendent sa réponse, au plus ce temps-là, en regardant de temps en temps. */
const TRIAL_MS = 2_500;
const CHECK_MS = 250;
/** Attente totale d'une demande pendant une panne, pause et essai compris. */
const MAX_WAIT_MS = 5_500;
/** Un rafraîchissement qui n'a rien donné après ce temps ne bloque plus les suivants. */
const REFRESH_MS = 30_000;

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

/** Fin de la pause demandée par Sakugabooru, commune à toutes les demandes : insister prolongerait le blocage. */
let pausedUntil = 0;

/** Sakugabooru débordé ou en panne (502, 503, 504) : les adresses qui ont échoué de suite, et la pause qui en découle. */
const outage = { failing: new Set<string>(), until: 0, pause: 0 };
/** Ses images et ses vidéos sont servies à part : elles marchent souvent quand la recherche est en panne, et ne disent rien d'elle. */
const isSearch = (url: string) => !url.includes('/data/');
const isDown = () => outage.failing.size >= FAILURES;

function noteOutage(url: string, trial: boolean) {
    outage.failing.add(url);
    // Parties avant la pause, les autres réponses en erreur ne l'allongent pas.
    if (!isDown() || (!trial && Date.now() < outage.until)) return;
    outage.pause = Math.min(MAX_FAILURE_PAUSE_MS, outage.pause * 2 || PAUSE_MS);
    outage.until = Date.now() + outage.pause;
}
function endOutage() {
    outage.failing.clear();
    outage.until = outage.pause = 0;
}

const pauseLeft = (url: string) => Math.max(0, Math.max(pausedUntil, isSearch(url) ? outage.until : 0) - Date.now());
/** Marque une réponse rendue sans avoir rien demandé à Sakugabooru, à part des siennes dans les statistiques. */
export const PAUSED = 'paused';
const pausedResponse = () => new Response(null, { status: Date.now() < pausedUntil ? 429 : 503, statusText: PAUSED });

/**
 * Jusqu'à trois essais, le premier qui réussit gagne. Une connexion restée bloquée ne répondra
 * jamais : on n'attend pas sa fin pour réessayer, mais on la garde au cas où elle serait juste lente.
 */
export function fetchWithRetry(url: string, init?: RequestInit): Promise<Response> {
    if (pauseLeft(url) > PATIENCE_MS) return Promise.resolve(pausedResponse());
    const giveUpWaiting = Date.now() + MAX_WAIT_MS;
    return new Promise((resolve, reject) => {
        const running = new Set<AbortController>();
        let tries = 0;
        let done = false;
        /** A déjà attendu une pause : pas une deuxième. */
        let waited = false;
        let next: ReturnType<typeof setTimeout> | undefined;
        /** Réponse en erreur, rendue telle quelle si aucun essai ne fait mieux. */
        let refused: Response | undefined;
        const refuse = (response: Response) => {
            void refused?.body?.cancel().catch(() => {});
            refused = response;
        };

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
            const left = pauseLeft(url);
            if (left) {
                if (running.size || (left <= PATIENCE_MS && Date.now() < giveUpWaiting)) return plan(Math.min(left, CHECK_MS));
                return finish(refused ?? pausedResponse());
            }
            const trial = isSearch(url) && isDown();
            if (trial) outage.until = Date.now() + TRIAL_MS;
            tries++;
            const controller = new AbortController();
            running.add(controller);
            plan(SLOW_MS);
            fetch(url, { ...init, cache: 'no-store', signal: controller.signal }).then(response => {
                running.delete(controller);
                if (done) return void response.body?.cancel().catch(() => {});
                if (response.status === 429) {
                    const asked = Number(response.headers.get('retry-after')) * 1000;
                    pausedUntil = Date.now() + Math.min(MAX_PAUSE_MS, asked > 0 ? asked : PAUSE_MS);
                    if (waited || tries > RETRY_DELAYS_MS.length || pauseLeft(url) > PATIENCE_MS) return finish(response);
                    waited = true;
                    refuse(response);
                    return plan(pauseLeft(url));
                }
                if (isSearch(url) && response.status < 500) endOutage();
                if (isSearch(url) && response.status > 501 && response.status < 505) noteOutage(url, trial);
                if (response.status < 500) return finish(response);
                refuse(response);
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

/** Réponses périmées en cours de rafraîchissement : une demande suffit, même si beaucoup de visiteurs arrivent ensemble. */
const refreshing = new Map<string, number>();
function refresh(cache: Cache, url: string, ttl: number, init?: RequestInit) {
    if (Date.now() < (refreshing.get(url) ?? 0)) return;
    refreshing.set(url, Date.now() + REFRESH_MS);
    runInBackground(fetchWithRetry(url, init)
        .then(response => response.ok ? store(cache, url, response, ttl) : response.body?.cancel())
        .finally(() => refreshing.delete(url)));
}

export async function cachedFetch(url: string, ttl: number, init?: RequestInit): Promise<Response> {
    const cache = edgeCache();
    const hit = await cache?.match(url).catch(() => undefined);
    if (cache && hit) {
        if (Date.now() > Number(hit.headers.get(FRESH_UNTIL) ?? 0)) refresh(cache, url, ttl, init);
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
