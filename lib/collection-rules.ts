/** Collections : des favoris rangés par thème. Règles communes au navigateur et au serveur ; seul le serveur fait foi. */
import { parseLine } from './account-rules';

export const COLLECTION_NAME_MAX = 40;
export const MAX_COLLECTIONS = 100;
/** Clips montrés au plus sur une page publique : les derniers rangés. */
export const PUBLIC_CLIPS = 600;
/** Likes envoyés au compte en une fois, juste après la connexion. */
export const LIKES_BATCH = 100;
export const MAX_LIKES = 2000;

export interface Collection {
    /** Tiré au sort par le navigateur : il existe même sans compte. */
    id: string;
    name: string;
    /** Visible par tous, avec le lien. */
    open: boolean;
    /** Les derniers rangés d'abord. Ce sont toujours des favoris. */
    clips: number[];
}

/** Ce que son propriétaire montre sur son profil, en plus de ses collections publiques. */
export interface Shows { favorites: boolean; likes: boolean }

export const COLLECTION_ID = /^[a-f0-9]{16}$/;
export const newCollectionId = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), byte => byte.toString(16).padStart(2, '0')).join('');
export const parseCollectionName = (value: unknown) => parseLine(value, COLLECTION_NAME_MAX) || null;

/** Page publique d'un membre, ou d'une de ses collections. */
export const profileHref = (name: string, collection?: string) => `/u/${name}${collection ? `/${collection}` : ''}`;
