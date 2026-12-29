/** Clips proposés par les visiteurs : règles communes au navigateur et au serveur ; seul le serveur fait foi. */
export const POST_MAX_BYTES = 80_000_000;
export const POST_MAX_SECONDS = 30;
/** Image de la carte : côté le plus long, en pixels, et poids maximal. */
export const POST_IMAGE_SIZE = 1280;
export const POST_IMAGE_MAX_BYTES = 600_000;
/** Longueur des textes. */
export const POST_TEXTS = { title: 150, animators: 150, source: 500, note: 500 } as const;
/** Un autre clip du site : son adresse, celle de Sakugabooru, ou son numéro. */
export const CLIP_LINK = String.raw`(?:\S*(?:\/clips\/|\/post\/show\/))?([1-9]\d{0,8})(?:[\/?#]\S*)?`;
const CLIP_LINK_ONLY = new RegExp(`^${CLIP_LINK}$`);
/** Son numéro, ou null. */
export const parseClipLink = (text: string) => Number(CLIP_LINK_ONLY.exec(text.trim())?.[1]) || null;
export const POST_MAX_ANIMATORS = 8;
/** Clips d'une même personne qui peuvent attendre une réponse en même temps. */
export const MAX_WAITING = 3;

/** Leurs numéros, de 900 à 999 millions, sont bien au-dessus de ceux de Sakugabooru : favoris et commentaires marchent sans rien changer. */
export const FIRST_POST = 900_000_000;
export const isPostId = (id: number | string) => /^9\d{8}$/.test(String(id));

/** Raisons d'un refus, telles que le visiteur les lit. En français pour l'administrateur : components/admin-posts.tsx. */
export const REFUSALS = {
    animation: 'It does not show an animated cut.',
    quality: 'The quality is too low.',
    known: 'This cut is already on Sakugaa.',
    long: 'It is too long, or shows several scenes.',
    rights: 'It cannot be published for copyright reasons.',
    rules: 'It does not follow the posting rules.',
} as const;
export type Refusal = keyof typeof REFUSALS;

export type PostStatus = 'waiting' | 'published' | 'refused';

export const postVideo = (file: string) => `/api/posts/${file}.mp4`;
export const postImage = (file: string) => `/api/posts/${file}.jpg`;
