import { NextResponse } from "next/server";
import { sourceImage } from "@/lib/source-image";

const IMAGE = /^(?:(?:preview|sample|jpeg)\/)?[a-f0-9]{32}\.(?:jpg|jpeg|png|gif|webp)$/i;
const VIDEO = /^[a-f0-9]{32}\.(?:mp4|webm|mov)$/i;

export async function GET(_request: Request, { params }: { params: Promise<{ path: string[] }> }) {
    const path = (await params).path.join('/');

    // Les vidéos ne transitent plus par ici : on renvoie vers le CDN source,
    // qui sait répondre aux requêtes partielles (voir lib/proxy.ts).
    if (VIDEO.test(path)) return NextResponse.redirect(`https://www.sakugabooru.com/data/${path}`, 308);
    if (!IMAGE.test(path)) return NextResponse.json({ error: 'Invalid path' }, { status: 400 });

    const image = await sourceImage(path);
    if (!image.ok) return image;
    return new Response(image.body, {
        headers: {
            'Content-Type': image.headers.get('content-type') || 'image/jpeg',
            'Cache-Control': 'public, max-age=2592000, immutable',
            'CDN-Cache-Control': 'public, max-age=2592000',
        },
    });
}
