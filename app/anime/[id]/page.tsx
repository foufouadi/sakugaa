import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { BackLink } from '@/components/back-link';
import { CONTAINER } from '@/components/card-grid';
import { isPlainList, parseListState, TagClips } from '@/components/tag-clips';
import { FullTitle } from '@/components/full-title';
import { Trail } from '@/components/json-ld';
import { animeHref } from '@/lib/featured-artists';
import { fullTitle, prettyTag } from '@/lib/pretty-tag';
import { getClips, resolveAnime } from '@/lib/sakuga';

export const dynamic = 'force-dynamic';

/** Films dont le nom court perd celui de la série, que les gens tapent dans Google : « Conan Movie 29 ». */
const FULL_IN_SEARCH = /^(detective_conan|my_hero_academia|naruto_shippuuden)_movie/;

/** Au-delà, Google coupe le titre. */
const TITLE_ROOM = 60;

interface PageProps {
    params: Promise<{ id: string }>;
    searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export async function generateMetadata({ params, searchParams }: PageProps): Promise<Metadata> {
    const resolved = await resolveAnime((await params).id);
    if (!resolved) return { title: 'Anime not found', robots: { index: false } };
    const long = fullTitle(resolved.tag);
    const name = long && FULL_IN_SEARCH.test(resolved.tag) ? long : prettyTag(resolved.tag);
    const full = long === name ? null : long;
    const state = parseListState(await searchParams);
    const title = `${name} sakuga: best animation cuts`;
    return {
        title: (title.length > TITLE_ROOM ? `${name} sakuga` : title) + (state.page > 1 ? `, page ${state.page}` : ''),
        description: `The best animation cuts from ${name}${full && full.length <= TITLE_ROOM ? ` (${full})` : ''}, frame by frame and with their animators`,
        alternates: { canonical: animeHref(resolved.tag) },
        ...(isPlainList(state) ? {} : { robots: { index: false, follow: true } }),
    };
}

export default async function AnimeSeriesPage({ params, searchParams }: PageProps) {
    const resolved = await resolveAnime((await params).id);
    if (!resolved) notFound();

    const { tag } = resolved;
    const [visible, state] = await Promise.all([getClips(tag, 1, 1, 21_600).catch(() => null), searchParams.then(p => parseListState(p))]);
    // Aucun clip visible : l'étiquette existe, mais Sakugabooru cache ses clips.
    if (visible?.length === 0) notFound();

    return (
        <main className="min-h-screen bg-background text-foreground">
            <Trail steps={[['Anime', '/anime'], [prettyTag(tag)]]} />
            <div className={`${CONTAINER} pt-32 pb-20`}>
                <BackLink href="/anime">All anime</BackLink>
                <div className="mt-8">
                    <TagClips tag={tag} title={prettyTag(tag)} subtitle={<FullTitle tag={tag} />} basePath={animeHref(tag)} state={state} />
                </div>
            </div>
        </main>
    );
}
