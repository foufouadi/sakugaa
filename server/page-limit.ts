/**
 * Pages qu'une même connexion peut ouvrir par minute. Personne n'en lit autant, un programme qui copie le site
 * si : même après avoir réussi le test de robot de Cloudflare, il n'ira pas plus vite.
 */
import { rateLimitKey } from '../lib/rate-limit';
import { botLabel, requestKind } from './analytics';
import { allowed, type Limiter } from './env';

export async function isTooFast(request: Request, url: URL, limiter: Limiter | undefined): Promise<boolean> {
    if (request.method !== 'GET') return false;
    const kind = requestKind(request, url);
    // Les pages que le navigateur prépare tout seul ne comptent pas. Les robots qui donnent leur nom se limitent eux-mêmes.
    if ((kind !== 'page' && kind !== 'nav') || request.headers.has('next-router-prefetch') || request.headers.has('next-router-segment-prefetch') || botLabel(request)) return false;
    return !await allowed(limiter, `page:${rateLimitKey(request)}`).catch(() => true);
}

export const tooFastResponse = () => new Response(`<!DOCTYPE html>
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
</html>`, { status: 429, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Retry-After': '60', 'X-Robots-Tag': 'noindex' } });
