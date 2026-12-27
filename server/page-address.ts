/**
 * Étiquettes ajoutées aux liens par les réseaux sociaux, les publicités et la vérification de Cloudflare (« cf_chl »).
 * Aucune page ne les lit sur le serveur.
 */
const TRACKING = /^(?:utm_\w+|_*cf_chl_\w+|fbclid|gclid|gbraid|wbraid|dclid|msclkid|ttclid|twclid|yclid|li_fat_id|epik|rdt_cid|igshid|igsh|mc_[ce]id|_hsenc|_hsmi|srsltid|ref|ref_src|ref_url)$/i;

/** Page du site, et non une route, un fichier ou une adresse de Cloudflare. */
export const isPage = (url: URL) => !/^\/(?:api|_next|cdn-cgi)\//.test(url.pathname);

/**
 * La même adresse sans ces étiquettes, différentes pour chaque visiteur : ils partagent alors la page déjà prête.
 * Le navigateur garde l'adresse complète, et les statistiques y lisent d'où il vient (voir analytics.ts).
 */
export function withoutTracking(url: URL): URL {
    const extra = [...url.searchParams.keys()].filter(name => TRACKING.test(name));
    if (!extra.length) return url;
    const clean = new URL(url);
    for (const name of extra) clean.searchParams.delete(name);
    return clean;
}

/**
 * La même page en simple lecture, à cette adresse. Après sa vérification, Cloudflare laisse passer le navigateur
 * avec un envoi (POST) : lui refuser la page le bloquerait. « cf » dit de quel robot il s'agit.
 */
export function readRequest(request: Request, url: URL): Request {
    const headers = new Headers(request.headers);
    headers.delete('content-length');
    headers.delete('content-type');
    return new Request(url, { headers, cf: (request as Request & { cf?: unknown }).cf } as RequestInit);
}
