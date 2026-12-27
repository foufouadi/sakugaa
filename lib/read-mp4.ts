/** Lecture d'une vidéo de Sakugabooru par morceaux : jamais le fichier entier. */
import { fetchWithTimeout } from '@/lib/edge-cache';
import { findTrailingIndex, joinHeadAndIndex } from '@/lib/mp4';

const HEAD_BYTES = 1_000_000;
const MAX_INDEX_BYTES = 2_000_000;
const HEADERS = { 'User-Agent': 'Sakugaa/1.0 (https://sakugaa.com)' };

export const sourceVideo = (file: string) => `https://www.sakugabooru.com/data/${file}`;

export async function readRange(url: string, range: string, maxBytes: number): Promise<Uint8Array<ArrayBuffer>> {
    const response = await fetchWithTimeout(url, { headers: { ...HEADERS, Range: `bytes=${range}` } });
    // Sans réponse partielle, on recevrait la vidéo entière.
    if (response.status !== 206 || Number(response.headers.get('content-length')) > maxBytes) {
        await response.body?.cancel();
        throw new Error(response.status === 206 ? 'video too heavy' : `video unreadable (HTTP ${response.status})`);
    }
    return new Uint8Array(await response.arrayBuffer());
}

/** Début du fichier, recollé à son index quand celui-ci se trouve à la fin : environ 1 Mo, quelle que soit la taille de la vidéo. */
export async function readHead(url: string): Promise<Uint8Array<ArrayBuffer>> {
    const head = await readRange(url, `0-${HEAD_BYTES - 1}`, HEAD_BYTES);
    const split = findTrailingIndex(head);
    if (!split || split.end <= head.byteLength) return head;
    const index = await readRange(url, `${split.end}-`, MAX_INDEX_BYTES);
    return joinHeadAndIndex(head, index, split);
}
