import { frameResponse } from './frame-key';

/**
 * Miniature de Sakugabooru, telle quelle : une dizaine de Ko. Demandée une seule fois pour toutes les villes, puis
 * gardée pour toujours : elle reste visible quand Sakugabooru est en panne.
 */
const PATH = /^(?:\/api\/proxy\/)?preview\/([a-f0-9]{32})\.jpg$/i;

/** Empreinte du clip, ou null si cette adresse n'est pas celle d'une miniature. */
export const previewId = (path: string) => PATH.exec(path)?.[1]?.toLowerCase() ?? null;

/** Adresse dans le cache, et nom dans R2. */
export const previewKey = (id: string) => `https://sakugaa.com/api/preview/${id}`;
export const previewStoreKey = (id: string) => `preview/${id}.jpg`;
export const previewResponse = frameResponse;
