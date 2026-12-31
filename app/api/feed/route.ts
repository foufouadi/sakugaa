import { NextResponse } from 'next/server';
import { BEST, FEED_PAGE, LAST_PAGE, LAST_TAG_PAGE, RECENT } from '@/lib/feed';
import { daysAgo, getClips, resolveAnime, resolveArtist, SAFE, SAFE_TAGS } from '@/lib/sakuga';

const RECENT_DAYS = 30;
const HOUR = 3600;

/** L'étiquette d'un animateur ou d'un anime ; rien d'autre : ce n'est pas une porte ouverte sur la recherche. */
const resolve = async (name: string) => (await resolveArtist(name) ?? await resolveAnime(name))?.tag ?? null;

/** Une page de clips pour le fil « For you » : les mieux notés, ceux du moment, ou ceux d'un nom. « drawings » : les dessins au lieu des animations finies. */
export async function GET(request: Request) {
    const { searchParams } = new URL(request.url);
    const source = searchParams.get('from') ?? BEST;
    const page = Number(searchParams.get('page') ?? 1);
    if (!Number.isInteger(page) || page < 1 || page > (LAST_PAGE[source] ?? LAST_TAG_PAGE)) {
        return NextResponse.json({ error: 'Unknown page' }, { status: 404 });
    }
    const kind = searchParams.has('drawings') ? `${SAFE} production_materials` : SAFE_TAGS;
    try {
        const tag = source === BEST ? '' : source === RECENT ? `date:>=${daysAgo(RECENT_DAYS)}` : await resolve(source);
        const clips = tag === null ? [] : await getClips(`${tag} ${kind} order:score`.trim(), page, FEED_PAGE, HOUR);
        return NextResponse.json(clips.filter(clip => clip.isVideo && !clip.explicit), { headers: { 'Cache-Control': `public, max-age=${HOUR}` } });
    } catch {
        return NextResponse.json({ error: 'Sakugabooru did not answer' }, { status: 502 });
    }
}
