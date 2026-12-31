/**
 * Pages qu'une même connexion peut ouvrir par minute. Personne n'en lit autant, un programme qui copie le site
 * si : même après avoir réussi le test de robot de Cloudflare, il n'ira pas plus vite.
 */
import { rateLimitKey } from '../lib/rate-limit';
import { isRealBrowser, realBrowserCookie } from '../lib/real-browser';
import { isInternal, isKnownRobot, isSearchEngine, isVerifiedPreview } from './analytics';
import { allowed, type Database, type Limiter } from './env';

export interface PageLimits {
    PAGE_LIMIT?: Limiter;
    /** Pages que le navigateur prépare tout seul pendant qu'on regarde la page en cours : bien plus nombreuses. */
    PREFETCH_LIMIT?: Limiter;
}

const isPrefetch = (request: Request) => request.headers.has('next-router-prefetch') || request.headers.has('next-router-segment-prefetch');

/** Réponse à donner quand cette connexion va trop vite, sinon null. Seuls le site lui-même et les moteurs de recherche ne sont pas comptés. */
export async function tooFast(request: Request, env: PageLimits): Promise<Response | null> {
    if (isInternal(request) || isSearchEngine(request)) return null;
    const prefetch = isPrefetch(request);
    const [name, limiter] = prefetch ? ['prefetch', env.PREFETCH_LIMIT] as const : ['page', env.PAGE_LIMIT] as const;
    if (await allowed(limiter, `${name}:${rateLimitKey(request)}`).catch(() => true)) return null;
    return prefetch ? new Response(null, { status: 429, headers: REFUSED }) : tooFastPage();
}

const REFUSED = { 'Cache-Control': 'no-store', 'Retry-After': '60' };

/** Petite page à part, envoyée sans démarrer Next. « extra » : ce qui s'ajoute à l'en-tête de la page. */
const smallPage = (title: string, text: string, headers: Record<string, string>, extra = '') => new Response(`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0a0a0b;color:#fafafa;font:16px/1.6 system-ui,sans-serif}
main{max-width:26rem;padding:2rem;text-align:center}
h1{margin:0 0 .75rem;font-size:1.75rem;line-height:1.2}
p{margin:0;color:#a1a1aa}
</style>${extra}
</head>
<body>
<main>
<h1>${title}</h1>
<p>${text}</p>
</main>
</body>
</html>`, { status: 429, headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8', 'X-Robots-Tag': 'noindex' } });

const tooFastPage = () => smallPage('Slow down a little', 'You opened a lot of pages in a very short time. Wait a minute, then reload this one.', REFUSED);

/**
 * Pages pas encore prêtes que tout le site peut fabriquer par minute, tous visiteurs confondus : chacune fait jusqu'à
 * huit demandes à Sakugabooru. Comptées dans la base, donc ensemble pour toutes les villes.
 * Du 18 au 28 décembre 2026, les visiteurs ont ouvert 3 pages différentes par minute en général, 29 au plus. Le robot
 * du 28 décembre en demandait environ 75.
 */
const NEW_PAGES = { visitors: { id: 1, limit: 40 }, robots: { id: 2, limit: 20 } } as const;
/** Pages qui ne demandent rien à Sakugabooru : elles s'ouvrent toujours, et ne sont pas comptées. */
const OWN_PAGES = /^\/(?:about|updates|contact|privacy|legal|account|profile|favorites|for-you|admin|u\/[A-Za-z0-9_]{3,20}(?:\/[a-f0-9]{16})?)\/?$/;
/** Base lente ou en panne : la page n'attend pas plus longtemps, et passe. */
const PATIENCE_MS = 1_000;
const WAIT_SECONDS = 5;
/** Sans cookie possible, la page se recharge moins souvent, jusqu'à ce que l'afflux soit passé. */
const LONG_WAIT_SECONDS = 20;

/** Pour les statistiques : worker.ts la lit, puis la retire. */
const note = (text: string) => ({ 'X-Sakugaa-Note': text });

/** Créée au premier besoin. Une ligne pour les visiteurs, une pour les robots connus : un compte qui redescend avec le temps. */
let ready = false;
/** Compte cette page. True si la limite est dépassée, false aussi quand la base ne répond pas. */
async function isRush(db: Database, { id, limit }: typeof NEW_PAGES[keyof typeof NEW_PAGES]): Promise<boolean> {
    if (!ready) await db.prepare('CREATE TABLE IF NOT EXISTS new_pages (id INTEGER PRIMARY KEY, level REAL NOT NULL, at INTEGER NOT NULL)').run();
    ready = true;
    const row = await db.prepare(`INSERT INTO new_pages (id, level, at) VALUES (?4, 1, ?1)
        ON CONFLICT (id) DO UPDATE SET level = min(?2, max(0, level - max(0, ?1 - at) * ?3) + 1), at = max(at, ?1) RETURNING level`)
        // Le compte ne monte pas au-delà du double : tout redevient normal une minute après la fin d'un afflux.
        .bind(Date.now(), limit * 2, limit / 60_000, id).first<{ level: number }>();
    return (row?.level ?? 0) > limit;
}

/**
 * À appeler avant de fabriquer une page. Pendant un afflux, un visiteur sans le cookie d'un vrai navigateur reçoit
 * une page qui le pose et s'ouvre toute seule ; sinon null. Les moteurs de recherche passent et ne sont pas comptés.
 * Les autres robots connus ont leur propre compte : ils ne prennent jamais la place des visiteurs.
 */
export async function mustWait(request: Request, db: Database | undefined, ctx: { waitUntil(task: Promise<unknown>): void }): Promise<Response | null> {
    // Une page préparée d'avance par le navigateur ne demande rien à Sakugabooru.
    if (!db || isInternal(request) || isSearchEngine(request) || isPrefetch(request) || OWN_PAGES.test(new URL(request.url).pathname)) return null;
    const robot = isKnownRobot(request);
    const counting = isRush(db, robot ? NEW_PAGES.robots : NEW_PAGES.visitors).catch(() => false);
    if (!robot && (isRealBrowser(request.headers.get('cookie')) || isVerifiedPreview(request))) {
        ctx.waitUntil(counting);
        return null;
    }
    const rush = await Promise.race([counting, new Promise<boolean>(resolve => setTimeout(resolve, PATIENCE_MS, false))]);
    if (!rush) return null;
    // Un robot connu sait ce que veut dire cette réponse : il revient plus tard.
    if (robot) return new Response(null, { status: 429, headers: { ...REFUSED, ...note('known robots: too many new pages') } });
    return waitPage(new URL(request.url).protocol === 'https:');
}

const waitPage = (secure: boolean) => smallPage('One moment', 'Lots of pages are being opened right now. This one will open by itself in a few seconds.', { ...REFUSED, ...note('waiting page: too many new pages') }, `
<noscript><meta http-equiv="refresh" content="${LONG_WAIT_SECONDS}"></noscript>
<script>
setTimeout(function () {
  var cookie = '${realBrowserCookie(secure)}';
  document.cookie = cookie;
  var kept = document.cookie.indexOf(cookie.split(';')[0]) >= 0;
  setTimeout(function () { location.reload(); }, kept ? 0 : ${(LONG_WAIT_SECONDS - WAIT_SECONDS) * 1000});
}, ${WAIT_SECONDS * 1000});
</script>`);
