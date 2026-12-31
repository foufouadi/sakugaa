import { NextResponse } from 'next/server';
import type { ClipFacts } from '@/lib/feed';
import { bothStages } from '@/lib/stage';
import { getAnyClip } from '@/lib/visitor-clips';

/** Ce que le fil « For you » montre à côté du lecteur, sans ouvrir la page du clip. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        const clip = await getAnyClip((await params).id);
        if (!clip) return NextResponse.json({ error: 'Unknown clip' }, { status: 404 });
        const { tags, source, fileUrl, fileSize, ext, versions } = clip;
        const facts: ClipFacts = { tags, source, fileUrl, fileSize, ext, comparable: Boolean(bothStages(versions)) };
        return NextResponse.json(facts, { headers: { 'Cache-Control': 'public, max-age=3600' } });
    } catch {
        return NextResponse.json({ error: 'Sakugabooru did not answer' }, { status: 502 });
    }
}
