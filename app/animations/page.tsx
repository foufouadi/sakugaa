import type { Metadata } from 'next';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { CONTAINER } from '@/components/card-grid';
import { ClipGrid } from '@/components/clip-card';
import { PendingLabel } from '@/components/link-pending';
import { Pagination } from '@/components/pagination';
import { ReadyFrames } from '@/components/ready-frames';
import { SeasonBar } from '@/components/season-bar';
import { TagSearch } from '@/components/tag-search';
import { SortToggle } from '@/components/sort-toggle';
import { TrackEmpty } from '@/components/page-views';
import { FullTitle } from '@/components/full-title';
import { EmptySearch } from '@/components/empty-search';
import { animeHref, artistHref } from '@/lib/featured-artists';
import { isSeasonTag, seasonOf } from '@/lib/season';
import { COMPARABLE, isComparableSearch, NEWEST } from '@/lib/comparable';
import { isStagedSearch, STAGED } from '@/lib/staged';
import { getAddedSeries, getAddedTags, getClipCount, getClips, getRelated, hasComparable, hasExceptions, hasStaged, isFull, PAGE_SIZE, prettyTag, resolveAnime, resolveArtist } from '@/lib/sakuga';

export const dynamic = 'force-dynamic';

/** Au-delà, l'adresse n'en garde pas plus. */
const MAX_TAGS = 6;
/** Étiquette de Sakugabooru pour les dessins : genga, layouts, storyboards… */
const DRAWINGS = 'production_materials';

interface PageProps {
    searchParams: Promise<{ search?: string | string[]; page?: string | string[]; sort?: string | string[] }>;
}

async function parse(searchParams: PageProps['searchParams']) {
    const { search, page, sort } = await searchParams;
    const tags = [...new Set(String(search ?? '').split(/[\s,]+/).filter(Boolean))].slice(0, MAX_TAGS);
    const pageNumber = Math.min(5000, Math.max(1, parseInt(String(page ?? '1'), 10) || 1));
    // Sans choix dans l'adresse : les plus récents, sauf les clips à comparer, les mieux notés d'abord.
    const top = sort === 'top';
    return { tags, page: pageNumber, top };
}

/** « fighting -cgi » → « Fighting, without Cgi » */
function describeTags(tags: string[]): string {
    const kept = tags.filter(t => !t.startsWith('-')).map(prettyTag).join(', ');
    const dropped = tags.filter(t => t.startsWith('-')).map(t => prettyTag(t.slice(1))).join(', ');
    return [kept, dropped && `without ${dropped}`].filter(Boolean).join(', ');
}

function listHref(tags: string[], page = 1, top = false) {
    const params = new URLSearchParams();
    if (tags.length) params.set('search', tags.join(' '));
    if (top) params.set('sort', 'top');
    if (page > 1) params.set('page', String(page));
    const query = params.toString();
    return query ? `/animations?${query}` : '/animations';
}

export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
    const { tags, page } = await parse(searchParams);
    const subject = describeTags(tags);
    const suffix = page > 1 ? `, page ${page}` : '';
    const canonicalTags = [...tags].sort();
    // Un seul animateur ou un seul anime : sa page est la version que Google doit retenir.
    const single = tags.length === 1 && page === 1 ? tags[0]! : null;
    const artist = single ? await resolveArtist(single).catch(() => null) : null;
    const anime = single && !artist ? await resolveAnime(single).catch(() => null) : null;
    const own = artist ? artistHref(artist.tag) : anime ? animeHref(anime.tag) : null;
    return {
        title: (subject ? `${subject} sakuga clips` : 'All sakuga clips') + suffix,
        description: subject
            ? `The best ${subject} animated scenes`
            : 'Search 100,000+ clips by anime or animator',
        alternates: { canonical: own ?? listHref(canonicalTags, page) },
        ...(tags.length > 1 || page > 1 ? { robots: { index: false, follow: true } } : {}),
    };
}

async function Suggested({ tags, hasAnime, top }: { tags: string[]; hasAnime: boolean; top: boolean }) {
    const suggested = tags.length < MAX_TAGS ? await getRelated(tags.join(' '), hasAnime).catch(() => []) : [];
    if (!suggested.length) return null;
    return (
        <>
            <span className="mx-1 h-5 w-px bg-border" aria-hidden="true" />
            <span className="text-xs font-medium text-muted-foreground mr-1">{tags.length ? 'In these clips:' : 'Popular:'}</span>
            {suggested.map(tag => (
                <Link key={tag} href={listHref([...tags, tag], 1, top)} prefetch={false} rel="nofollow" className="btn-smooth text-xs px-3.5 py-1.5 rounded-full font-medium border bg-card text-muted-foreground border-border hover:border-white/30 hover:text-foreground">
                    <PendingLabel>{prettyTag(tag)}</PendingLabel>
                </Link>
            ))}
        </>
    );
}

async function Results({ tags, page, anime, top }: { tags: string[]; page: number; anime: string[]; top: boolean }) {
    // Le filtre des dessins classe par note de lui-même ; la liste de Sakugabooru, par date.
    const order = isComparableSearch(tags) && !isStagedSearch(tags) ? (top ? [] : [NEWEST]) : (top ? ['order:score'] : []);
    const wanted = [...tags, ...order].join(' ');
    const [clips, total] = await Promise.all([getClips(wanted, page), getClipCount(wanted)]);
    const last = total === null ? undefined : Math.max(1, Math.min(5000, Math.ceil(total / PAGE_SIZE)));

    if (clips.length === 0) {
        const season = tags.find(isSeasonTag);
        const wanted = tags.filter(tag => !tag.startsWith('-') && !isSeasonTag(tag));
        const popular = page === 1 && wanted.length <= 1 && !season ? await getRelated('', false).catch(() => []) : [];
        return (
            <div className="text-center py-24">
                {page === 1 && (anime.length > 1 ? <TrackEmpty query={tags.join(' ')} /> : <EmptySearch query={tags.join(' ')} />)}
                <h2 className="text-2xl font-bold text-foreground mb-2">No clips found</h2>
                <p className="text-muted-foreground mb-8">
                    {page > 1 ? 'You have reached the end of this list.'
                        : season && anime.length === 1 ? `Sakugabooru doesn't say which clips are from season ${seasonOf(season)}. You can see them all together:`
                        : anime.length > 1 ? 'A clip belongs to one anime only. Pick one:'
                            : wanted.length > 1 ? 'No clip has all of these at once. Try one:'
                                : `Clips are sorted by anime, animator and what moves on screen. Try another word${popular.length ? ', or something popular this week:' : '.'}`}
                </p>
                {page === 1 && (wanted.length > 1 || season) && (
                    <div className="mb-8 flex flex-wrap justify-center gap-2.5">
                        {(anime.length > 1 ? anime : wanted).map(tag => (
                            <Link key={tag} href={listHref([tag])} prefetch={false} className="btn-smooth text-sm px-4 py-2 rounded-full font-medium border bg-card text-foreground border-border hover:border-white/30">
                                <PendingLabel>{prettyTag(tag)}</PendingLabel>
                            </Link>
                        ))}
                    </div>
                )}
                {popular.length > 0 && (
                    <div className="mb-8 flex flex-wrap justify-center gap-2.5">
                        {popular.map(tag => (
                            <Link key={tag} href={listHref([tag])} prefetch={false} className="btn-smooth text-sm px-4 py-2 rounded-full font-medium border bg-card text-foreground border-border hover:border-white/30">
                                <PendingLabel>{prettyTag(tag)}</PendingLabel>
                            </Link>
                        ))}
                    </div>
                )}
                <Link href={page > 1 ? listHref(tags) : '/animations'} className="btn-smooth inline-flex px-7 py-3.5 rounded-full border border-white/15 bg-[#23232C] text-foreground text-sm font-semibold hover:bg-[#2E2E3A] hover:border-white/30">
                    {page > 1 ? 'Back to first page' : 'Browse all clips'}
                </Link>
            </div>
        );
    }

    // Un personnage ou un studio vient des visiteurs : tous ses clips n'ont pas encore son nom.
    const character = page === 1 && !anime.length ? tags.find(tag => getAddedTags().byTag.get(tag)?.kind === 'character') : undefined;
    const studio = page === 1 ? tags.find(tag => getAddedTags().byTag.get(tag)?.kind === 'studio' && !getAddedTags().studios.get(tag)?.length) : undefined;
    const series = character ? await getAddedSeries(character).catch(() => null) : null;

    return (
        <>
            {character && series && (
                <p className="mb-6 text-sm text-muted-foreground">
                    Clips tagged <span className="text-foreground">{prettyTag(character)}</span> by visitors. Not all of them are tagged yet: <Link href={animeHref(series)} prefetch={false} className="text-foreground underline underline-offset-4">see all of {prettyTag(series.replace(/_series$/, ''))}</Link>.
                </p>
            )}
            {studio && (
                <p className="mb-6 text-sm text-muted-foreground">
                    Clips tagged <span className="text-foreground">{prettyTag(studio)}</span> by visitors. Not all of them are tagged yet.
                </p>
            )}
            <ReadyFrames clips={clips} />
            <ClipGrid clips={clips} first />
            <Pagination page={page} hasNext={(isComparableSearch(tags) || isStagedSearch(tags) || isFull(clips) || hasExceptions(tags)) && page < (last ?? 5000)} href={next => listHref(tags, next, top)} last={last} />
        </>
    );
}

export default async function AnimationsPage({ searchParams }: PageProps) {
    const { tags, page, top } = await parse(searchParams);
    const subject = describeTags(tags);
    const found = await Promise.all(tags.map(tag => tag.startsWith('-') ? null : resolveAnime(tag).catch(() => null)));
    const anime = tags.filter((_, i) => found[i]);
    // Un bouton qui mènerait à une page vide n'est pas montré. Sans réponse de Sakugabooru, on le laisse.
    const others = tags.filter(tag => tag !== DRAWINGS && tag !== `-${DRAWINGS}` && tag !== COMPARABLE && tag !== STAGED);
    const staged = isStagedSearch(tags);
    const [canCompare, drawn, hasStages] = await Promise.all([
        isComparableSearch(tags) || hasComparable(others.join(' ')).catch(() => true),
        tags.includes(DRAWINGS) ? null : getClipCount([...others, DRAWINGS].join(' ')),
        staged || hasStaged(others.join(' ')).catch(() => true),
    ]);

    return (
        <main className="min-h-screen bg-background text-foreground">
            <div className="pt-32 pb-12">
                <div className={CONTAINER}>
                    <div className="flex flex-col lg:flex-row items-start lg:items-end justify-between gap-6 mb-8">
                        <div>
                            <h1 className="text-4xl md:text-6xl font-bold tracking-tight leading-[1.02]">
                                {subject || 'Explore clips'}
                            </h1>
                            {anime.length === 1 && <FullTitle tag={anime[0]!} />}
                        </div>
                        <TagSearch tags={tags} keep={top ? { sort: 'top' } : {}} hint={<>Add a season to an anime: <span className="text-foreground">attack on titan s2</span></>} />
                    </div>

                    {anime.length === 1 && (
                        <div className="mb-5">
                            <SeasonBar tag={anime[0]!} tags={tags} href={part => listHref([...part.split(' '), ...tags.filter(t => t !== anime[0] && !isSeasonTag(t))], 1, top)} />
                        </div>
                    )}

                    <div className="flex flex-wrap gap-2.5 items-center mt-1">
                        {drawn !== 0 && <Link
                            href={listHref(tags.includes(DRAWINGS) ? tags.filter(t => t !== DRAWINGS) : [...tags.filter(t => t !== `-${DRAWINGS}` && t !== STAGED), DRAWINGS], 1, top)}
                            prefetch={false}
                            aria-current={tags.includes(DRAWINGS) ? 'true' : undefined}
                            className={`btn-smooth text-xs px-3.5 py-1.5 rounded-full font-medium border ${
                                tags.includes(DRAWINGS)
                                    ? 'bg-white text-black border-white'
                                    : 'bg-card text-foreground border-border hover:border-white/30'
                            }`}
                        >
                            <PendingLabel>Drawings only</PendingLabel>
                        </Link>}
                        {canCompare && <Link
                            href={listHref(isComparableSearch(tags) ? tags.filter(t => t !== COMPARABLE) : [...others, COMPARABLE], 1, top)}
                            prefetch={false}
                            rel="nofollow"
                            aria-current={isComparableSearch(tags) ? 'true' : undefined}
                            className={`btn-smooth text-xs px-3.5 py-1.5 rounded-full font-medium border ${
                                isComparableSearch(tags)
                                    ? 'bg-white text-black border-white'
                                    : 'bg-card text-foreground border-border hover:border-white/30'
                            }`}
                        >
                            <PendingLabel>Compare with drawings</PendingLabel>
                        </Link>}
                        {hasStages && <Link
                            href={listHref(staged ? others : [...others, STAGED], 1, top)}
                            prefetch={false}
                            rel="nofollow"
                            title="Clips with several stages, from the first drawings to the finished shot"
                            aria-current={staged ? 'true' : undefined}
                            className={`btn-smooth text-xs px-3.5 py-1.5 rounded-full font-medium border ${
                                staged
                                    ? 'bg-white text-black border-white'
                                    : 'bg-card text-foreground border-border hover:border-white/30'
                            }`}
                        >
                            <PendingLabel>All stages</PendingLabel>
                        </Link>}
                        {/* Mène à une autre page : pendant une recherche, il l'effacerait. */}
                        {tags.length === 0 && <Link href="/studios" prefetch={false} className="btn-smooth inline-flex items-center gap-1 text-xs pl-3.5 pr-2.5 py-1.5 rounded-full font-medium border bg-card text-foreground border-border hover:border-white/30">
                            <PendingLabel>Studios</PendingLabel>
                            <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                        </Link>}
                        <SortToggle
                            selected={top ? 1 : 0}
                            choices={[{ label: 'Newest', href: listHref(tags, 1, false) }, { label: 'Top rated', href: listHref(tags, 1, true) }]}
                        />
                        <Suggested tags={tags} hasAnime={anime.length > 0} top={top} />
                    </div>
                </div>
            </div>

            <div className={`${CONTAINER} pb-20 min-h-[60vh]`}>
                <Results tags={tags} page={page} anime={anime} top={top} />
            </div>
        </main>
    );
}
