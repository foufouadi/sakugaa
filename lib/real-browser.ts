/**
 * Dit que la page a tourné dans un vrai navigateur. La même valeur pour tout le monde, donc il n'identifie personne.
 * Écrit par le script d'une page ; lu par la règle Cloudflare « copieur » et par server/page-limit.ts.
 */
const NAME = 'real_browser';

export const isRealBrowser = (cookies: string | null | undefined) => Boolean(cookies?.split('; ').includes(`${NAME}=1`));

export const realBrowserCookie = (secure: boolean) => `${NAME}=1; Max-Age=${30 * 86_400}; path=/; SameSite=Lax${secure ? '; Secure' : ''}`;
