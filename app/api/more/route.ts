import { NextResponse } from 'next/server';
import { getMoreFrom } from '@/lib/sakuga';
import { getAnyClip } from '@/lib/visitor-clips';

/** Les suggestions d'un autre animateur du même clip, ou de son anime. */
export async function GET(request: Request) {
    const { searchParams } = new URL(request.url);
    const clip = await getAnyClip(searchParams.get('clip') ?? '').catch(() => null);
    const artist = searchParams.get('artist');
    // Seulement les animateurs et l'anime de ce clip : ce n'est pas une porte ouverte sur la recherche.
    if (!clip || !clip.tags.some(tag => (tag.type === 'artist' || tag.type === 'copyright') && tag.name === artist)) {
        return NextResponse.json({ error: 'Unknown clip or name' }, { status: 404 });
    }
    try {
        return NextResponse.json(await getMoreFrom(clip, artist!), { headers: { 'Cache-Control': 'public, max-age=3600' } });
    } catch {
        return NextResponse.json({ error: 'Sakugabooru did not answer' }, { status: 502 });
    }
}
