import { getCloudflareContext } from '@opennextjs/cloudflare';
import { edgeCache } from '@/lib/edge-cache';
import { DAILY_LIMIT, isSpent, spendFrame, type BudgetEnv } from '@/lib/frame-budget';
import { frameKey, frameResponse, frameStoreKey, frameTime, type FrameStore } from '@/lib/frame-key';
import { findWindow } from '@/lib/mp4-window';
import { rateLimitKey } from '@/lib/rate-limit';
import { readHead, readRange, sourceVideo } from '@/lib/read-mp4';
import { withinBudget } from '@/server/day-budget';
import type { AccountEnv } from '@/server/env';

/**
 * Première image d'un clip, nette, extraite par Cloudflare. La vidéo démarre sur
 * cette même image : le passage de la miniature à la lecture est invisible.
 * Avec « ?t= », l'image à cet instant : c'est l'aperçu des liens partagés.
 */
const VIDEO = /^[a-f0-9]{32}\.mp4$/i;
const WIDTH = 1280;
/** Au-delà, l'image complète précédente est trop loin : on garde le début du clip. */
const MAX_WINDOW_BYTES = 8_000_000;
const OVERLOADED = /too many requests/i;
const RETRY_DELAYS_MS = [700, 1_800];
/** En dessous de ce poids, l'image est noire, blanche ou presque unie. */
const BLANK_BYTES = 22_000;
const HOUR = 3_600;

interface RateLimit { limit(options: { key: string }): Promise<{ success: boolean }> }

interface Media {
    input(video: ReadableStream<Uint8Array>): {
        transform(options: { width: number; fit: 'scale-down' }): {
            output(options: { mode: 'frame'; time: string; format: 'jpg' }): { response(): Promise<Response> };
        };
    };
}

const isOverloaded = (error: unknown) => error instanceof Error && OVERLOADED.test(error.message);

/** Réessaie un peu plus tard quand Cloudflare a trop d'extractions en cours. */
async function extractAt(media: Media, video: Uint8Array<ArrayBuffer>, time: string, env: BudgetEnv): Promise<ArrayBuffer | null> {
    await spendFrame(env);
    for (const delay of RETRY_DELAYS_MS) {
        try {
            return await extractOnce(media, video, time);
        } catch (error) {
            if (!isOverloaded(error)) throw error;
            await new Promise(resolve => setTimeout(resolve, delay * (1 + Math.random() / 2)));
        }
    }
    return extractOnce(media, video, time);
}

async function extractOnce(media: Media, video: Uint8Array<ArrayBuffer>, time: string): Promise<ArrayBuffer | null> {
    const body = new Response(video).body;
    if (!body) return null;
    const image = await media.input(body)
        .transform({ width: WIDTH, fit: 'scale-down' })
        .output({ mode: 'frame', time, format: 'jpg' })
        .response();
    if (!image.ok) throw new Error(`extraction refused (HTTP ${image.status})`);
    return image.arrayBuffer();
}

/** Première image, ou celle d'une seconde plus tard si le clip s'ouvre sur un écran vide. */
async function extract(media: Media, video: Uint8Array<ArrayBuffer>, env: BudgetEnv): Promise<ArrayBuffer | null> {
    const first = await extractAt(media, video, '0s', env);
    if (!first || first.byteLength >= BLANK_BYTES) return first;
    const later = await extractAt(media, video, '1s', env).catch(() => null);
    const best = later && later.byteLength > first.byteLength ? later : first;
    // Toujours vide : la miniature de Sakugabooru sera plus parlante.
    if (best.byteLength < BLANK_BYTES / 3) throw new Error('blank image');
    return best;
}

const firstFrame = async (media: Media, url: string, env: BudgetEnv) => extract(media, await readHead(url), env);

async function frameAt(media: Media, url: string, time: number, env: BudgetEnv): Promise<ArrayBuffer | null> {
    const window = findWindow(await readHead(url), time);
    if (!window || window.end - window.start > MAX_WINDOW_BYTES) throw new Error('moment not found');
    const samples = await readRange(url, `${window.start}-${window.end - 1}`, MAX_WINDOW_BYTES);
    return extractAt(media, window.build(samples), `${window.time.toFixed(3)}s`, env);
}

export async function GET(request: Request, { params }: { params: Promise<{ file: string }> }) {
    const { file } = await params;
    if (!VIDEO.test(file)) return new Response('Not found', { status: 404 });
    const time = frameTime(new URL(request.url));
    const start = `/api/frame/${file}`;

    // L'extraction ne marche pas avec « next dev » : on prend les images du site en ligne.
    if (process.env.NODE_ENV === 'development') return Response.redirect(`https://sakugaa.com${start}${time ? `?t=${time}` : ''}`);

    const cache = edgeCache();
    const key = frameKey(file, time);
    const hit = await cache?.match(key).catch(() => undefined);
    // Instant impossible à extraire : le début du clip vaut mieux que rien.
    const missing = (headers?: HeadersInit) => time
        ? new Response(null, { status: 302, headers: { ...headers, Location: start } })
        : new Response('Not found', { status: 404, ...(headers && { headers }) });
    if (hit) return hit.headers.get('content-type') === 'image/jpeg' ? hit : missing();

    let media: Media | undefined;
    let store: FrameStore | undefined;
    let budget: BudgetEnv = {};
    try {
        const env = getCloudflareContext().env as unknown as AccountEnv & BudgetEnv & { MEDIA?: Media; FRAME_LIMIT?: RateLimit; FRAME_NEW_LIMIT?: RateLimit; FRAMES?: FrameStore };
        media = env.MEDIA;
        store = env.FRAMES;
        // Un objet par demande : il compte ses propres extractions.
        budget = { ...(env.DB && { DB: env.DB }), ...(env.FRAME_DAILY_LIMIT && { FRAME_DAILY_LIMIT: env.FRAME_DAILY_LIMIT }) };
        // Sans limite, un seul visiteur pourrait épuiser les extractions du jour. Plus stricte avec « ?t= », où chaque instant est une nouvelle image.
        // Le site lui-même n'a pas d'adresse : il prépare les images de tout le monde.
        const limiter = time ? env.FRAME_LIMIT : env.FRAME_NEW_LIMIT;
        const isVisitor = request.headers.has('cf-connecting-ip');
        if (isVisitor && limiter && !(await limiter.limit({ key: rateLimitKey(request) })).success) return missing({ 'Cache-Control': 'no-store' });
        if (isVisitor && !await withinBudget(request, env, time ? 'moment' : 'frame')) return missing({ 'Cache-Control': 'no-store' });
    } catch {
        // Hors de Cloudflare : le navigateur garde la miniature de Sakugabooru.
    }
    if (!media) return new Response('Not available', { status: 404 });

    const url = sourceVideo(file);
    let overloaded = false;
    let spent = false;
    let reason = '';
    const image = await (isSpent() ? Promise.reject(new Error(DAILY_LIMIT)) : time ? frameAt(media, url, Number(time), budget) : firstFrame(media, url, budget)).catch((error: unknown) => {
        overloaded = isOverloaded(error);
        reason = error instanceof Error ? error.message : 'unknown error';
        spent = reason === DAILY_LIMIT;
        console.warn('Image non extraite', file, error instanceof Error ? error.message : error);
        return null;
    });
    // Lus par worker.ts pour les statistiques, puis retirés : les extractions faites, et la note.
    const made = { 'X-Sakugaa-Made': String(budget.made ?? 0) };
    // Passager : rien n'est mémorisé, la prochaine visite réessaiera.
    if (overloaded || spent) return missing({ ...made, 'Cache-Control': 'no-store', 'X-Sakugaa-Note': `thumbnail: ${spent ? DAILY_LIMIT : 'too many requests'}` });
    // Gardée pour toujours : aucune ville n'aura à la refaire.
    if (image) await store?.put(frameStoreKey(file, time), image, { httpMetadata: { contentType: 'image/jpeg' } }).catch(() => {});
    const response = image
        ? frameResponse(image)
        // Échec mémorisé une heure, pour ne pas relire la vidéo à chaque visite.
        : new Response('failed', { headers: { 'Content-Type': 'text/plain', 'Cache-Control': `public, max-age=${HOUR}` } });
    // Attendu : la page envoyée juste après doit trouver l'image dans le cache.
    await cache?.put(key, response.clone()).catch(() => {});
    if (image) response.headers.set('X-Sakugaa-Made', made['X-Sakugaa-Made']);
    return image ? response : missing({ ...made, 'Cache-Control': `public, max-age=${HOUR}`, 'X-Sakugaa-Note': `thumbnail: ${reason || 'no usable frame'}`.slice(0, 200) });
}
