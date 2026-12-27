/**
 * Pages qu'une même connexion peut ouvrir par minute. Personne n'en lit autant, un programme qui copie le site
 * si : même après avoir réussi le test de robot de Cloudflare, il n'ira pas plus vite.
 */
import { rateLimitKey } from '../lib/rate-limit';
import { isInternal, isSearchEngine } from './analytics';
import { allowed, type Limiter } from './env';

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

const tooFastPage = () => new Response(`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Slow down a little | Sakugaa</title>
<style>
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0a0a0b;color:#fafafa;font:16px/1.6 system-ui,sans-serif}
main{max-width:26rem;padding:2rem;text-align:center}
h1{margin:0 0 .75rem;font-size:1.75rem;line-height:1.2}
p{margin:0;color:#a1a1aa}
</style>
</head>
<body>
<main>
<h1>Slow down a little</h1>
<p>You opened a lot of pages in a very short time. Wait a minute, then reload this one.</p>
</main>
</body>
</html>`, { status: 429, headers: { ...REFUSED, 'Content-Type': 'text/html; charset=utf-8', 'X-Robots-Tag': 'noindex' } });
