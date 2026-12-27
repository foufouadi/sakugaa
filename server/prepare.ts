/**
 * Images du bas de la page, fabriquées d'avance pour être prêtes quand on y descend. C'est le navigateur
 * qui le demande, une fois la page ouverte et après un geste du visiteur : un programme qui ne fait que télécharger les pages, même
 * déguisé en visiteur, ne fait donc rien fabriquer.
 */
import { MAX_PREPARED } from '../lib/prepare-limit';
import { rateLimitKey } from '../lib/rate-limit';
import { botLabel } from './analytics';
import { withinBudget } from './day-budget';
import { allowed, siteOrigin, type AccountEnv, type Limiter } from './env';
import { readText } from './http';

const FRAME = /^\/api\/frame\/[a-f0-9]{32}\.mp4$/;
/** Cloudflare refuse les extractions au-delà d'un certain nombre à la fois. */
const AT_ONCE = 2;
const MAX_BODY = 5_000;

export interface PrepareEnv extends AccountEnv {
    WORKER_SELF_REFERENCE?: { fetch(request: Request): Promise<Response> };
    FRAME_NEW_LIMIT?: Limiter;
}

/** « isStored » dit si l'image existe déjà. */
export async function prepareResponse(request: Request, env: PrepareEnv, ctx: { waitUntil(task: Promise<unknown>): void }, isStored: (path: string) => Promise<boolean>): Promise<Response> {
    const done = new Response(null, { status: 204 });
    const self = env.WORKER_SELF_REFERENCE;
    const own = new URL(request.url).origin;
    if (request.method !== 'POST' || !self || botLabel(request)) return done;
    if (![siteOrigin(env), own].includes(request.headers.get('origin') ?? '')) return done;

    const key = `prepare:${rateLimitKey(request)}`;
    if (!await allowed(env.ACCOUNT_LIMIT, key).catch(() => true)) return done;
    const raw = await readText(request, MAX_BODY).catch(() => null);
    if (!raw) return done;
    let body: unknown;
    try { body = JSON.parse(raw); } catch { return done; }
    if (!Array.isArray(body)) return done;
    const queue = [...new Set(body.filter((path): path is string => typeof path === 'string' && FRAME.test(path)))].slice(0, MAX_PREPARED);

    const work = async () => {
        for (let path = queue.shift(); path; path = queue.shift()) {
            if (await isStored(path)) continue;
            // Une par image à fabriquer : le site s'appelle lui-même, les limites de la route ne s'appliquent pas.
            if (!await allowed(env.FRAME_NEW_LIMIT, key) || !await withinBudget(request, env, 'frame')) return void (queue.length = 0);
            // Un appel par image : chacune a son propre temps de calcul.
            const response = await self.fetch(new Request(own + path));
            await response.body?.cancel();
            // Refus passager, comme le plafond du jour atteint : les suivantes seraient refusées aussi.
            if (!response.ok && response.headers.get('cache-control') === 'no-store') queue.length = 0;
        }
    };
    ctx.waitUntil(Promise.all(Array.from({ length: AT_ONCE }, () => work().catch(() => {}))));
    return done;
}
