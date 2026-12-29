import { getCloudflareContext } from "@opennextjs/cloudflare";
import { NextResponse } from "next/server";
import { edgeCache } from "@/lib/edge-cache";
import type { FrameStore } from "@/lib/frame-key";
import { previewId, previewKey, previewResponse, previewStoreKey } from "@/lib/preview-image";
import { sourceImage } from "@/lib/source-image";

const IMAGE = /^(?:(?:preview|sample|jpeg)\/)?[a-f0-9]{32}\.(?:jpg|jpeg|png|gif|webp)$/i;
const VIDEO = /^[a-f0-9]{32}\.(?:mp4|webm|mov)$/i;

/** Range la miniature pour toutes les villes, après la réponse. worker.ts a déjà regardé si elle y était. */
function keepPreview(id: string, image: ArrayBuffer) {
    try {
        const { env, ctx } = getCloudflareContext() as unknown as { env: { FRAMES?: FrameStore }; ctx: { waitUntil(task: Promise<unknown>): void } };
        ctx.waitUntil(Promise.allSettled([
            env.FRAMES?.put(previewStoreKey(id), image, { httpMetadata: { contentType: 'image/jpeg' } }),
            edgeCache()?.put(previewKey(id), previewResponse(image)),
        ]));
    } catch {
        // Hors de Cloudflare : rien n'est gardé.
    }
}

export async function GET(_request: Request, { params }: { params: Promise<{ path: string[] }> }) {
    const path = (await params).path.join('/');

    // Les vidéos ne transitent plus par ici : on renvoie vers le CDN source,
    // qui sait répondre aux requêtes partielles (voir lib/proxy.ts).
    if (VIDEO.test(path)) return NextResponse.redirect(`https://www.sakugabooru.com/data/${path}`, 308);
    if (!IMAGE.test(path)) return NextResponse.json({ error: 'Invalid path' }, { status: 400 });

    const image = await sourceImage(path);
    if (!image.ok) return image;
    const preview = previewId(path);
    if (preview && image.headers.get('content-type')?.startsWith('image/jpeg')) {
        const bytes = await image.arrayBuffer().catch(() => null);
        // Coupée en route : le navigateur va la chercher lui-même, et rien n'est gardé.
        if (!bytes?.byteLength) return NextResponse.redirect(`https://www.sakugabooru.com/data/${path}`, { status: 302, headers: { 'Cache-Control': 'no-store' } });
        keepPreview(preview, bytes);
        return previewResponse(bytes);
    }
    return new Response(image.body, {
        headers: {
            'Content-Type': image.headers.get('content-type')!,
            'Cache-Control': 'public, max-age=2592000, immutable',
            'CDN-Cache-Control': 'public, max-age=2592000',
        },
    });
}
