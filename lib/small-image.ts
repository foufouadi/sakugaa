/**
 * Petite version d'un dessin fixe, pour les cartes des listes : environ dix fois plus légère. Fabriquée une seule
 * fois, puis gardée pour toujours. La page du clip, elle, montre toujours le fichier d'origine.
 */
/** À changer avec les réglages ci-dessous, pour refaire les images. */
const VERSION = 1;
/** Assez large pour rester nette sur l'écran d'un téléphone. */
export const SMALL = { width: 960, quality: 80 } as const;
/** Même adresse que dans le proxy (voir lib/proxy.ts) : la version réduite de Sakugabooru, ou le fichier d'origine. */
const FILE = /^(?:sample\/)?([a-f0-9]{32})\.(?:jpe?g|png|webp)$/i;

/** Empreinte du dessin, ou null si ce fichier n'en est pas un. */
export const stillId = (file: string) => FILE.exec(file)?.[1]?.toLowerCase() ?? null;

/** Adresse dans le cache, et nom dans R2. */
export const smallKey = (id: string) => `https://sakugaa.com/api/small/${id}?v=${VERSION}`;
export const smallStoreKey = (id: string) => `small${VERSION}/${id}.webp`;

export const smallResponse = (image: ArrayBuffer) =>
    new Response(image, { headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'public, max-age=2592000, immutable' } });
