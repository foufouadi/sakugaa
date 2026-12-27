/**
 * Extrait léger d'un clip : ses premières secondes, sans le son, pour les vidéos qui démarrent toutes seules.
 * Fabriqué une seule fois (voir app/api/excerpt), puis gardé pour toujours. La page du clip lit toujours l'original.
 */
/** À changer avec les réglages ci-dessous, pour refaire les extraits. */
const VERSION = 1;
export const EXCERPT_SECONDS = 8;
/** Une carte, et le grand clip en haut d'une page. */
export const EXCERPT_WIDTHS = [854, 1280] as const;
export type ExcerptWidth = typeof EXCERPT_WIDTHS[number];
const PATH = /^\/api\/excerpt\/(854|1280)\/([a-f0-9]{32})\.mp4$/i;
const SOURCE = /^https:\/\/(?:www\.)?sakugabooru\.com\/data\/([a-f0-9]{32}\.mp4)$/i;

/** Adresse de l'extrait d'une vidéo de Sakugabooru, ou '' si son format n'en a pas. */
export function excerptUrl(video: string, width: ExcerptWidth): string {
    const file = SOURCE.exec(video)?.[1];
    return file ? `/api/excerpt/${width}/${file}` : '';
}

/** Nom d'un extrait dans R2. */
export const excerptName = (width: number, id: string) => `excerpt${VERSION}/${width}/${id}.mp4`;

/** Extrait demandé par cette adresse : son nom dans R2, et son adresse dans le cache. */
export function askedExcerpt(path: string) {
    const [, width, id] = PATH.exec(path.toLowerCase()) ?? [];
    if (!id) return null;
    const name = excerptName(Number(width), id);
    return { width: Number(width), file: `${id}.mp4`, name, key: `https://sakugaa.com/__${name}` };
}

export const excerptResponse = (video: ArrayBuffer) =>
    new Response(video, { headers: { 'Content-Type': 'video/mp4', 'Cache-Control': 'public, max-age=2592000, immutable', 'Accept-Ranges': 'bytes' } });

/** Le morceau demandé : Safari ne lit une vidéo que par morceaux. */
export async function partOf(whole: Response, range: string | null): Promise<Response> {
    const [, first, last] = /^bytes=(\d+)-(\d*)$/.exec(range ?? '') ?? [];
    if (!first) return whole;
    const video = await whole.arrayBuffer();
    const [from, to] = [Number(first), Math.min(last ? Number(last) : Infinity, video.byteLength - 1)];
    if (from > to) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${video.byteLength}` } });
    const headers = new Headers(whole.headers);
    headers.set('Content-Range', `bytes ${from}-${to}/${video.byteLength}`);
    headers.set('Content-Length', String(to - from + 1));
    return new Response(video.slice(from, to + 1), { status: 206, headers });
}
