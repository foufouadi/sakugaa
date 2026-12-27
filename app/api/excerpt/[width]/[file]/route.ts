import { getCloudflareContext } from '@opennextjs/cloudflare';
import { edgeCache } from '@/lib/edge-cache';
import { askedExcerpt, EXCERPT_SECONDS, excerptResponse } from '@/lib/excerpt';
import { spendFrame, type BudgetEnv } from '@/lib/frame-budget';
import type { FrameStore } from '@/lib/frame-key';
import { findStart } from '@/lib/mp4-window';
import { rateLimitKey } from '@/lib/rate-limit';
import { readHead, readRange, sourceVideo } from '@/lib/read-mp4';
import { withinBudget } from '@/server/day-budget';
import { allowed, type AccountEnv, type Limiter } from '@/server/env';

/**
 * Fabrique l'extrait léger d'un clip (voir lib/excerpt.ts). worker.ts a déjà regardé s'il existe : ce visiteur-ci
 * reçoit tout de suite une réponse vide, et son navigateur lit le clip d'origine. Les suivants auront l'extrait.
 */
/** Partie de la vidéo à lire, au plus : un Worker n'a que 128 Mo de mémoire. */
const MAX_BYTES = 16_000_000;
/** Un début de vidéo aussi léger est gardé tel quel. */
const LIGHT_BYTES = 1_000_000;
/** Si l'outil de Cloudflare ne peut pas, un début de vidéo plus lourd ne vaut pas la peine d'être gardé. */
const MAX_UNTOUCHED_BYTES = 5_000_000;
const OVERLOADED = /too many requests/i;
/** Temps laissé à une fabrication avant qu'une autre demande puisse réessayer, et mémoire d'un échec. */
const MAKING_SECONDS = 60;
const FAILED_SECONDS = 86_400;

interface Media {
    input(video: ReadableStream<Uint8Array>): {
        transform(options: { width: number; fit: 'scale-down' }): {
            output(options: { mode: 'video'; audio: false }): { response(): Promise<Response> };
        };
    };
}
interface ExcerptEnv extends AccountEnv, BudgetEnv { MEDIA?: Media; FRAMES?: FrameStore; FRAME_NEW_LIMIT?: Limiter }

/** Une fabrication à la fois : chacune tient plusieurs dizaines de Mo. */
let busy = false;

/** Le début du clip, réduit par Cloudflare si besoin. Null s'il resterait trop lourd. */
async function makeExcerpt(file: string, width: number, env: ExcerptEnv): Promise<Uint8Array<ArrayBuffer> | null> {
    const url = sourceVideo(file);
    const cut = findStart(await readHead(url), EXCERPT_SECONDS, MAX_BYTES);
    if (!cut) return null;
    const start = cut.build(await readRange(url, `${cut.start}-${cut.end - 1}`, MAX_BYTES));
    if (start.byteLength <= LIGHT_BYTES) return start;
    let light = start;
    if (env.MEDIA) {
        await spendFrame(env, EXCERPT_SECONDS);
        try {
            const video = await env.MEDIA.input(new Response(start).body!).transform({ width, fit: 'scale-down' }).output({ mode: 'video', audio: false }).response();
            if (!video.ok) throw new Error(`excerpt refused (HTTP ${video.status})`);
            light = new Uint8Array(await video.arrayBuffer());
        } catch (error) {
            // Trop de vidéos à la fois chez Cloudflare : ce sera pour un prochain visiteur.
            if (error instanceof Error && OVERLOADED.test(error.message)) throw error;
            console.warn('Extrait non réduit', file, error instanceof Error ? error.message : error);
        }
    }
    const best = light.byteLength && light.byteLength < start.byteLength ? light : start;
    return best === start && start.byteLength > MAX_UNTOUCHED_BYTES ? null : best;
}

async function prepare(request: Request, { width, file, name, key }: NonNullable<ReturnType<typeof askedExcerpt>>, env: ExcerptEnv) {
    const cache = edgeCache();
    // En cours de fabrication, ou impossible à faire.
    if (busy || !cache || !env.FRAMES || await cache.match(key)) return;
    if (!await allowed(env.FRAME_NEW_LIMIT, `excerpt:${rateLimitKey(request)}`) || !await withinBudget(request, env, 'excerpt')) return;
    const note = (text: string, seconds: number) => cache.put(key, new Response(text, { headers: { 'Content-Type': 'text/plain', 'Cache-Control': `public, max-age=${seconds}` } }));
    busy = true;
    try {
        await note('making', MAKING_SECONDS);
        // Un objet à part : il compte ses propres extractions.
        const excerpt = await makeExcerpt(file, width, { ...env });
        if (!excerpt) return await note('failed', FAILED_SECONDS);
        await env.FRAMES.put(name, excerpt.buffer, { httpMetadata: { contentType: 'video/mp4' } });
        await cache.put(key, excerptResponse(excerpt.buffer));
    } finally {
        busy = false;
    }
}

export async function GET(request: Request) {
    const asked = askedExcerpt(new URL(request.url).pathname);
    if (!asked) return new Response('Not found', { status: 404 });
    const { env, ctx } = getCloudflareContext() as unknown as { env: ExcerptEnv; ctx: { waitUntil(task: Promise<unknown>): void } };
    ctx.waitUntil(prepare(request, asked, env).catch(error => console.warn('Extrait non fabriqué', asked.file, error instanceof Error ? error.message : error)));
    return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
}
