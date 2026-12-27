import { getCloudflareContext } from '@opennextjs/cloudflare';
import { edgeCache } from '@/lib/edge-cache';
import type { FrameStore } from '@/lib/frame-key';
import { rateLimitKey } from '@/lib/rate-limit';
import { SMALL, smallKey, smallResponse, smallStoreKey, stillId } from '@/lib/small-image';
import { sourceImage } from '@/lib/source-image';
import { withinBudget } from '@/server/day-budget';
import { allowed, type AccountEnv, type Limiter } from '@/server/env';

/**
 * Fabrique la petite version d'un dessin fixe (voir lib/small-image.ts). worker.ts a déjà regardé si elle existe.
 * Si l'outil de Cloudflare ne peut pas, le dessin part tel quel, ou sa miniature s'il est trop lourd pour une carte.
 */
const MAX_CARD_BYTES = 1_500_000;
/** Déjà assez léger : autant garder le quota pour les autres. */
const LIGHT_BYTES = 100_000;
/** L'outil n'accepte pas plus gros. */
const MAX_INPUT_BYTES = 20_000_000;
/** Quota gratuit du mois atteint : Cloudflare refuse, sans facturer. Inutile d'insister tout de suite. */
const QUOTA_REACHED = 9422;
const REST_MS = 600_000;
let restUntil = 0;
const HOUR = 3_600;
const MONTH = 2_592_000;

interface Images {
    input(image: ReadableStream<Uint8Array>): {
        transform(options: { width: number; fit: 'scale-down' }): {
            output(options: { format: 'image/webp'; quality: number; anim: false }): Promise<{ response(): Response }>;
        };
    };
}
interface SmallEnv extends AccountEnv { IMAGES?: Images; FRAMES?: FrameStore; FRAME_NEW_LIMIT?: Limiter }

async function shrink(images: Images, original: ArrayBuffer): Promise<ArrayBuffer | null> {
    try {
        const result = await images.input(new Response(original).body!).transform({ width: SMALL.width, fit: 'scale-down' })
            .output({ format: 'image/webp', quality: SMALL.quality, anim: false });
        const small = await result.response().arrayBuffer();
        return small.byteLength && small.byteLength < original.byteLength ? small : null;
    } catch (error) {
        if ((error as { code?: unknown } | null)?.code === QUOTA_REACHED) restUntil = Date.now() + REST_MS;
        console.warn('Petite image non fabriquée', error instanceof Error ? error.message : error);
        return null;
    }
}

export async function GET(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
    const file = (await params).path.join('/');
    const id = stillId(file);
    if (!id) return new Response('Not found', { status: 404 });
    const source = await sourceImage(file);
    if (!source.ok) return source;
    const original = await source.arrayBuffer();

    const { env, ctx } = getCloudflareContext() as unknown as { env: SmallEnv; ctx: { waitUntil(task: Promise<unknown>): void } };
    const size = original.byteLength;
    const useful = size > LIGHT_BYTES && size <= MAX_INPUT_BYTES && Date.now() > restUntil;
    const welcome = async () => await allowed(env.FRAME_NEW_LIMIT, `small:${rateLimitKey(request)}`) && await withinBudget(request, env, 'small');
    const small = env.IMAGES && useful && await welcome().catch(() => false) ? await shrink(env.IMAGES, original) : null;
    if (small) ctx.waitUntil(Promise.resolve(env.FRAMES?.put(smallStoreKey(id), small, { httpMetadata: { contentType: 'image/webp' } })).catch(() => {}));
    else if (size > MAX_CARD_BYTES) return new Response(null, { status: 302, headers: { Location: `/api/proxy/preview/${id}.jpg`, 'Cache-Control': `public, max-age=${HOUR}` } });
    const response = small ? smallResponse(small)
        : new Response(original, { headers: { 'Content-Type': source.headers.get('content-type') ?? 'image/jpeg', 'Cache-Control': `public, max-age=${size <= LIGHT_BYTES ? MONTH : HOUR}` } });
    ctx.waitUntil(Promise.resolve(edgeCache()?.put(smallKey(id), response.clone())).catch(() => {}));
    return response;
}
