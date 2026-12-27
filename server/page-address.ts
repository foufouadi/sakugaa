/** Page du site, et non une route, un fichier ou une adresse de Cloudflare. */
export const isPage = (url: URL) => !/^\/(?:api|_next|cdn-cgi)\//.test(url.pathname);
