/**
 * Robots déguisés en visiteurs : un navigateur ordinaire, une adresse différente à chaque page. Ils copient
 * le site et faussent les statistiques. Ils reçoivent une petite page avec un lien vers celle demandée :
 * une personne prise par erreur passe en un clic, sans cookie ni calcul, et un programme n'a rien à copier.
 */
import { botLabel } from './analytics';
import { allowed, type Limiter } from './env';

export const DISGUISED = 'Robot déguisé';

/** Vendeurs d'adresses et hébergeurs vus dans les copies du site : presque personne ne navigue depuis là. */
const RESELLERS = /bright data|code200|egihosting|subnet digital|ace data centers|web2objects|wookra|20 point networks/i;
/** GTT, un réseau de transit, affiché « RCN » : neuf copies sur dix passaient par lui le 20 décembre 2026. */
const TRANSIT = new Set([3257]);

interface Cf { asn?: number; asOrganization?: string }

/** Le lien de la petite page, ou une navigation dans le site. */
function fromSite(request: Request, url: URL): boolean {
    return request.headers.get('sec-fetch-site') === 'same-origin' || Boolean(request.headers.get('referer')?.startsWith(`${url.origin}/`));
}

export async function isDisguised(request: Request, url: URL, limiter: Limiter | undefined): Promise<boolean> {
    // Un robot qui donne son nom, ou le site lui-même, n'est pas déguisé. Un compte connecté non plus.
    if (botLabel(request) || request.headers.has('cookie') || fromSite(request, url)) return false;
    const cf = (request as Request & { cf?: Cf }).cf;
    if (RESELLERS.test(cf?.asOrganization ?? '') || TRANSIT.has(cf?.asn ?? 0)) return true;

    // Ailleurs, il faut une rafale : des pages profondes ouvertes sans que personne ait tapé ni cliqué
    // (« sec-fetch-user » absent), par le même navigateur et le même opérateur. Un lien ouvert depuis
    // une application de téléphone ressemble à ça : les téléphones sont laissés tranquilles.
    const agent = request.headers.get('user-agent') ?? '';
    const unprompted = request.headers.get('sec-fetch-site') === 'none' && !request.headers.has('sec-fetch-user');
    if (!unprompted || url.pathname === '/' || /mobi|android|iphone|ipad/i.test(agent)) return false;
    return !await allowed(limiter, `${cf?.asn ?? ''}|${agent}`).catch(() => true);
}

const escape = (text: string) => text.replace(/[&<>"']/g, char => `&#${char.charCodeAt(0)};`);

export function doorResponse(url: URL): Response {
    // Toujours une adresse du site : « //ailleurs.com » mènerait ailleurs.
    const target = escape(`${url.origin}${url.pathname}${url.search}`);
    return new Response(`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>One more click | Sakugaa</title>
<style>
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0a0a0b;color:#fafafa;font:16px/1.6 system-ui,sans-serif}
main{max-width:26rem;padding:2rem;text-align:center}
h1{margin:0 0 .75rem;font-size:1.75rem;line-height:1.2}
p{margin:0 0 1.75rem;color:#a1a1aa}
a{display:inline-block;padding:.75rem 1.5rem;border-radius:999px;background:#fafafa;color:#0a0a0b;font-weight:600;text-decoration:none}
a:focus-visible{outline:2px solid #fafafa;outline-offset:3px}
</style>
</head>
<body>
<main>
<h1>One more click</h1>
<p>A lot of robots are copying Sakugaa right now, and your connection looks like one of theirs. If you&#39;re a real person, sorry about that, your page is right here.</p>
<a href="${target}">Open the page</a>
</main>
</body>
</html>`, { status: 403, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
}
