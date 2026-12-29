/**
 * Entrée du Worker. Fabriquer une page avec Next prend 80 à 300 ms de calcul,
 * ce qui est lent et facturé au-delà de l'offre. On répond donc
 * depuis le cache avant de démarrer Next chaque fois que c'est possible.
 */
// @ts-expect-error : fichier créé par « opennextjs-cloudflare build », sans types.
import next from './.open-next/worker.js';
import { addedVersion, keepAddedTags, toAddedList, type AddedTags } from './lib/clip-tags';
import { errorNote } from './lib/error-note';
import { askedExcerpt, excerptResponse, partOf } from './lib/excerpt';
import { frameKey, frameResponse, frameStoreKey, frameTime } from './lib/frame-key';
import { isIncomplete } from './lib/incomplete';
import { keepPosting, type Posting } from './lib/posting';
import { isRemovedFile, keepRemoved, type Removed } from './lib/removed';
import { previewId, previewKey, previewResponse, previewStoreKey } from './lib/preview-image';
import { damagedState, ROUTER_STATE } from './lib/router-state';
import { smallKey, smallResponse, smallStoreKey, stillId } from './lib/small-image';
import { accountResponse } from './server/accounts';
import { checkAlerts, isInternal, isPlainRobot, logRequest, recordHit, saveSnapshot, type AnalyticsEnv } from './server/analytics';
import { cleanTags, currentTags } from './server/clip-tags';
import { cleanBudgets } from './server/day-budget';
import { isReady } from './server/env';
import { cleanMatches, matchResponse } from './server/matches';
import { isPage, readRequest, withoutTracking } from './server/page-address';
import { mustWait, tooFast, type PageLimits } from './server/page-limit';
import { cleanPosts, currentPosting } from './server/posts';
import { prepareResponse } from './server/prepare';
import { removedClips } from './server/removed';
import { currentUser } from './server/session';

interface Env extends AnalyticsEnv, PageLimits {
    WORKER_SELF_REFERENCE?: { fetch(request: Request): Promise<Response> };
}
interface Context { waitUntil(task: Promise<unknown>): void }
/** Note laissée par une route pour les statistiques (« overloaded »…), retirée avant l'envoi. */
const NOTE = 'x-sakugaa-note';
/** Images extraites pour cette demande : elles sont limitées par jour. */
const MADE = 'x-sakugaa-made';
/** Pendant la navigation, dit à Next avec quels paramètres la page a vraiment été faite. */
const REWRITTEN = 'x-nextjs-rewritten-query';

const FRESH_MS = 600_000;
/** Une page périmée est encore servie ce temps-là, pendant qu'une neuve se prépare. */
const KEEP_SECONDS = 86_400;
/** Page où il manque des clips, Sakugabooru étant en panne : elle sera vite refaite. */
const INCOMPLETE_SECONDS = 60;
const REFRESH_LOCK_SECONDS = 60;
const FRESH_UNTIL = 'X-Fresh-Until';
const REFRESH = 'X-Sakugaa-Refresh';
const PAGE_CACHE_CONTROL = 'private, no-cache, no-store, max-age=0, must-revalidate';

const ADMIN_PAGE = '/admin';
const FRAME = /^\/api\/frame\/([a-f0-9]{32}\.mp4)$/i;
const SMALL = '/api/small/';
/** Pages où se trouvent les clips postés par les visiteurs : les listes, et leur propre page. */
const POSTS = /^\/(posts|animations|clips\/9\d{8})(\/|$)|^\/(anime|artists)\/./;
/** Robots qui cherchent des failles WordPress ou des fichiers secrets. */
const SCANNER = /\/(wp-|wordpress|xmlrpc|\.env|\.git)|\.php$/i;
/**
 * Next répond différemment selon ces en-têtes : ils font partie de la clé. Pas « next-url », la page d'où l'on vient :
 * il ne sert qu'aux « routes interceptées », que le site n'utilise pas, et ferait recalculer le même clip à chaque fois.
 */
const VARY = ['rsc', ROUTER_STATE, 'next-router-prefetch', 'next-router-segment-prefetch'];
/** Traces d'une erreur survenue en cours de page : cette réponse ne doit pas être gardée. */
const BROKEN = /\$RX\(|data-dgst=|:E\{"digest"/;

const pageCache = () => (globalThis as unknown as { caches: { default: Cache } }).caches.default;

/** Image ou extrait déjà rangé : dans le cache de cette ville, sinon dans R2, commun à toutes les villes. */
async function readyFile(key: string, name: string, toResponse: (file: ArrayBuffer) => Response, env: Env, ctx: Context): Promise<Response | undefined> {
    const hit = await pageCache().match(key);
    // Un échec récent y est noté aussi, en texte.
    if (hit && !hit.headers.get('content-type')?.startsWith('text/')) return hit;
    await hit?.body?.cancel();
    const stored = await env.FRAMES?.get(name).catch(() => null);
    if (!stored) return undefined;
    const response = toResponse(await stored.arrayBuffer());
    ctx.waitUntil(pageCache().put(key, response.clone()).catch(() => {}));
    return response;
}

function cachedFrame(url: URL, file: string, env: Env, ctx: Context) {
    const time = frameTime(url);
    return readyFile(frameKey(file, time), frameStoreKey(file, time), frameResponse, env, ctx);
}

/** Rien n'est fabriqué pour un robot : c'est compté (voir server/day-budget.ts). */
const forRobot = (path: string) => new Response(null, { status: 302, headers: { Location: `/api/proxy/${path}`, 'Cache-Control': 'no-store' } });

async function pageKey(request: Request, url: URL, version: string): Promise<string> {
    const variant = JSON.stringify(VARY.map(name => request.headers.get(name)));
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(variant));
    const hash = [...new Uint8Array(digest, 0, 12)].map(byte => byte.toString(16).padStart(2, '0')).join('');
    // « _rsc » résume ces mêmes en-têtes, et « next-url » avec.
    const address = new URL(url);
    address.searchParams.delete('_rsc');
    // La version évite de servir une page qui réclame les fichiers d'une ancienne mise en ligne, ou qui montre un clip retiré.
    return `${url.origin}/__page/${version}/${hash}${address.pathname}${address.search}`;
}

async function storePage(key: string, response: Response, refreshing: boolean, ctx: Context) {
    const body = await response.text();
    const html = response.headers.get('content-type')?.includes('text/html');
    if (BROKEN.test(body) || (html && !body.trimEnd().endsWith('</html>'))) return;
    // Lu une fois la page finie. L'ancienne version, complète, vaut mieux qu'une neuve où il manque des clips.
    const incomplete = isIncomplete(ctx);
    if (incomplete && refreshing) return;
    const headers = new Headers(response.headers);
    headers.set('Cache-Control', `public, max-age=${incomplete ? INCOMPLETE_SECONDS : KEEP_SECONDS}`);
    headers.set(FRESH_UNTIL, String(Date.now() + (incomplete ? INCOMPLETE_SECONDS * 1000 : FRESH_MS)));
    // Le cache de Cloudflare ne sait pas gérer Vary : la clé s'en charge.
    headers.delete('Vary');
    await pageCache().put(key, new Response(body, { headers }));
}

/** Dans une demande à part : elle a son propre temps de calcul. */
async function refreshPage(key: string, request: Request, env: Env) {
    const lock = `${key}${key.includes('?') ? '&' : '?'}__lock`;
    if (!env.WORKER_SELF_REFERENCE || await pageCache().match(lock)) return;
    await pageCache().put(lock, new Response('1', { headers: { 'Cache-Control': `public, max-age=${REFRESH_LOCK_SECONDS}` } }));
    const headers = new Headers(request.headers);
    headers.set(REFRESH, '1');
    // Sans adresse de visiteur, l'appel est reconnu comme venant du site (voir isInternal).
    headers.delete('cf-connecting-ip');
    const response = await env.WORKER_SELF_REFERENCE.fetch(new Request(request.url, { headers }));
    // Lue jusqu'au bout, sinon la page s'arrête en cours de route.
    await response.arrayBuffer();
}

async function servePage(request: Request, url: URL, version: string, env: Env, ctx: Context): Promise<Response> {
    const key = await pageKey(request, url, version);
    const refreshing = request.headers.has(REFRESH) && isInternal(request);
    const hit = refreshing ? undefined : await pageCache().match(key);
    if (hit) {
        // Un robot repasse sur la même page des dizaines de fois par jour : il reçoit celle qu'on a, sans la faire recalculer.
        if (Date.now() > Number(hit.headers.get(FRESH_UNTIL)) && !isPlainRobot(request)) ctx.waitUntil(refreshPage(key, request, env).catch(() => {}));
        const headers = new Headers(hit.headers);
        headers.delete(FRESH_UNTIL);
        headers.set('Cache-Control', PAGE_CACHE_CONTROL);
        headers.set('Vary', VARY.join(', '));
        return new Response(hit.body, { headers });
    }
    const wait = refreshing ? null : await mustWait(request, env.DB, ctx);
    if (wait) return wait;
    const response: Response = await next.fetch(request, env, ctx);
    if (response.status === 200 && !response.headers.has('set-cookie')) {
        ctx.waitUntil(storePage(key, response.clone(), refreshing, ctx).catch(() => {}));
    }
    return response;
}

/** Ce qui change les pages sans nouvelle mise en ligne. Les autres n'ont qu'un bouton de plus quand tout le monde peut poster. */
function changes(url: URL, removed: Removed, { open, version }: Posting, tags: AddedTags): string {
    return removed.version + addedVersion(tags, url) + (POSTS.test(url.pathname) ? version : open ? '-posts' : '');
}

async function handle(request: Request, url: URL, env: Env, ctx: Context): Promise<Response> {
    if (SCANNER.test(url.pathname)) return new Response('Not found', { status: 404 });
    const [removed, posting, tags] = await Promise.all([removedClips(env.DB, ctx), currentPosting(env.DB, ctx), currentTags(env.DB, ctx)]);
    if (url.pathname.startsWith('/api/') && isRemovedFile(removed, url.href)) return new Response('Not found', { status: 404 });
    keepRemoved(ctx, removed);
    keepPosting(ctx, posting);
    keepAddedTags(ctx, tags);
    // Pour les barres de recherche : la même liste pour tout le monde, sans compte.
    if (url.pathname === '/api/added-tags' && request.method === 'GET') return Response.json(toAddedList(tags), { headers: { 'Cache-Control': 'public, max-age=60' } });
    const match = await matchResponse(request, url, env);
    if (match) return match;
    const account = await accountResponse(request, url, env, ctx);
    if (account) return account;
    if (request.method !== 'GET') return next.fetch(request, env, ctx);

    // Page des statistiques : une vraie page introuvable pour tous sauf l'admin, et jamais gardée en cache.
    if (url.pathname === ADMIN_PAGE) {
        const user = isReady(env) ? await currentUser(request, env).catch(() => null) : null;
        if (!user?.admin) return next.fetch(new Request(new URL('/__missing', url), request), env, ctx);
        return next.fetch(request, env, ctx);
    }

    const file = url.pathname.match(FRAME)?.[1];
    if (file) {
        const ready = await cachedFrame(url, file, env, ctx);
        if (ready) return ready;
        return isPlainRobot(request) ? forRobot(`preview/${file.slice(0, 32).toLowerCase()}.jpg`) : next.fetch(request, env, ctx);
    }
    const preview = previewId(url.pathname);
    if (preview) return await readyFile(previewKey(preview), previewStoreKey(preview), previewResponse, env, ctx) ?? next.fetch(request, env, ctx);
    const drawing = url.pathname.startsWith(SMALL) ? url.pathname.slice(SMALL.length) : '';
    const id = stillId(drawing);
    if (id) {
        const ready = await readyFile(smallKey(id), smallStoreKey(id), smallResponse, env, ctx);
        if (ready) return ready;
        return isPlainRobot(request) ? forRobot(drawing) : next.fetch(request, env, ctx);
    }
    const excerpt = askedExcerpt(url.pathname);
    if (excerpt) {
        const ready = await readyFile(excerpt.key, excerpt.name, excerptResponse, env, ctx);
        if (ready) return partOf(ready, request.headers.get('range'));
        return isPlainRobot(request) ? new Response(null, { status: 204 }) : next.fetch(request, env, ctx);
    }

    return isPage(url) && env.VERSION?.id ? servePage(request, url, env.VERSION.id + changes(url, removed, posting, tags), env, ctx) : next.fetch(request, env, ctx);
}

const worker = {
    async fetch(request: Request, env: Env, ctx: Context): Promise<Response> {
        let url = new URL(request.url);
        if (url.pathname === '/api/hit') return recordHit(request, env);
        if (url.pathname === '/api/prepare') return prepareResponse(request, env, ctx, async path => {
            const ready = await cachedFrame(new URL(path, url), path.slice(path.lastIndexOf('/') + 1), env, ctx);
            await ready?.body?.cancel();
            return Boolean(ready);
        });
        let asked = request;
        if (isPage(url)) {
            const refused = await tooFast(request, env);
            if (refused) {
                ctx.waitUntil(logRequest(env, request, url, 429));
                return refused;
            }
            // Avant de chercher la page, et avant Next : elle contient sa propre adresse, et servira à d'autres visiteurs.
            url = withoutTracking(url);
            if (request.method !== 'GET' || url.href !== request.url) asked = readRequest(request, url);
        }
        // Next répond 500 quand cet en-tête est abîmé. Sans lui, il envoie simplement la page entière.
        // Retiré avant Next, et pas après l'erreur : Next redirige selon ces en-têtes, et tournerait en rond.
        const damage = damagedState(request.headers);
        if (damage) {
            const headers = new Headers(request.headers);
            headers.delete(ROUTER_STATE);
            asked = new Request(asked, { headers });
        }
        let response: Response;
        try {
            response = await handle(asked, url, env, ctx);
        } catch (error) {
            ctx.waitUntil(logRequest(env, request, url, 500, error instanceof Error ? error.message : 'exception'));
            throw error;
        }
        if (request.method === 'HEAD') {
            await response.body?.cancel();
            response = new Response(null, response);
        } else if (url.href !== request.url && request.headers.has('rsc')) {
            const { searchParams } = new URL(url);
            searchParams.delete('_rsc');
            response = new Response(response.body, response);
            response.headers.set(REWRITTEN, searchParams.toString());
        }
        const note = response.headers.get(NOTE);
        const made = Number(response.headers.get(MADE)) || 0;
        if (note || response.headers.has(MADE)) {
            response = new Response(response.body, response);
            response.headers.delete(NOTE);
            response.headers.delete(MADE);
        }
        // Next redirige d'abord ces demandes : seule la réponse finale est notée, pour ne pas compter double.
        const damaged = response.status >= 300 && response.status < 400 ? '' : damage;
        const reason = note ?? ((response.status >= 500 && errorNote(ctx)) || damaged);
        ctx.waitUntil(logRequest(env, request, url, response.status, reason, made));
        return response;
    },

    /** Toutes les 15 minutes (voir « triggers » dans wrangler.jsonc). */
    async scheduled(_controller: unknown, env: Env, ctx: Context) {
        ctx.waitUntil(checkAlerts(env).catch(error => console.error('Alertes', error instanceof Error ? error.message : error)));
        ctx.waitUntil(cleanMatches(env).catch(error => console.error('Calages', error instanceof Error ? error.message : error)));
        ctx.waitUntil(cleanPosts(env).catch(error => console.error('Clips des visiteurs', error instanceof Error ? error.message : error)));
        ctx.waitUntil(cleanTags(env).catch(error => console.error('Étiquettes des visiteurs', error instanceof Error ? error.message : error)));
        ctx.waitUntil(cleanBudgets(env).catch(error => console.error('Parts du jour', error instanceof Error ? error.message : error)));
        ctx.waitUntil(saveSnapshot(env).catch(error => console.error('Résumé', error instanceof Error ? error.message : error)));
    },
};

export default worker;
