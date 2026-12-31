import Link from 'next/link';
import { ClipGrid } from '@/components/clip-card';
import { PendingLabel } from '@/components/link-pending';
import { Pagination } from '@/components/pagination';
import { ReadyFrames } from '@/components/ready-frames';
import { hasSeasons, SeasonBar } from '@/components/season-bar';
import { SortToggle } from '@/components/sort-toggle';
import { TagSearch } from '@/components/tag-search';
import { TrackEmpty } from '@/components/page-views';
import { partHref } from '@/lib/anime-parts';
import { isSeasonTag } from '@/lib/season';
import { COMPARABLE, isComparableSearch, NEWEST } from '@/lib/comparable';
import { getClipCount, getClips, hasComparable, hasExceptions, isFull, PAGE_SIZE } from '@/lib/sakuga';

/** Ce que l'adresse demande : page, tri et étiquettes cherchées. */
export interface ListState {
    page: number;
    sort: 'best' | 'new';
    tags: string[];
}

type Params = Record<string, string | string[] | undefined>;

const MAX_PAGE = 5000;
/** Étiquette de Sakugabooru pour les dessins : genga, layouts, storyboards… */
const DRAWINGS = 'production_materials';
// Sakugabooru accepte 6 étiquettes par recherche : la page, le tri, et quatre cherchées.
const MAX_TAGS = 4;
// Des étiquettes, éventuellement exclues (« -cgi »), sans joker. Les deux-points sont permis
// (« re:_zero… »), sauf pour les opérateurs de recherche (« rating:e », « order:… »).
const PLAIN_TAG = /^-?[^\s~*\-][^\s*]{0,99}$/;
const OPERATOR = /^(order|rating|date|score|user|id|md5|source|width|height|parent|pool|vote|fav|mpixels|filesize|ext|filetype|status|approver|holds|sub|limit|deleted|duration|tagcount|gentags|arttags|copytags):/;

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? '';

export function parseListState(params: Params): ListState {
    const page = Math.min(MAX_PAGE, Math.max(1, parseInt(one(params.page), 10) || 1));
    const tags = [...new Set(one(params.tags).toLowerCase().split(/[\s,]+/).filter(tag => isSeasonTag(tag) || PLAIN_TAG.test(tag) && !OPERATOR.test(tag.replace(/^-/, ''))))].slice(0, MAX_TAGS);
    return { page, sort: one(params.sort) === 'new' ? 'new' : 'best', tags };
}

/** Une recherche, un autre tri ou une page au-delà de la première ne sont pas à indexer. */
export function isPlainList(state: ListState): boolean {
    return state.page === 1 && state.sort === 'best' && state.tags.length === 0;
}

function query(state: Omit<ListState, 'page'> & { page?: number }, withTags = true): Record<string, string> {
    const params: Record<string, string> = {};
    if (withTags && state.tags.length) params.tags = state.tags.join(' ');
    if (state.sort === 'new') params.sort = 'new';
    if (state.page && state.page > 1) params.page = String(state.page);
    return params;
}

export function listHref(basePath: string, state: ListState): string {
    const search = new URLSearchParams(query(state)).toString();
    return search ? `${basePath}?${search}` : basePath;
}

const CHIP = 'btn-smooth inline-flex items-center gap-1.5 text-xs px-3.5 py-1.5 rounded-full font-medium border';
const CHIP_ON = `${CHIP} bg-white text-black border-white`;
const CHIP_OFF = `${CHIP} bg-card text-muted-foreground border-border hover:border-white/30 hover:text-foreground`;

export async function TagClips({ tag, title, subtitle, basePath, state, withAnime = false, top }: {
    tag: string;
    title: React.ReactNode;
    subtitle?: React.ReactNode;
    basePath: string;
    state: ListState;
    /** La recherche propose aussi les anime (page d'un animateur). */
    withAnime?: boolean;
    /** Au-dessus du tri. */
    top?: React.ReactNode;
}) {
    const narrowed = [tag, ...state.tags];
    const drawings = state.tags.includes(DRAWINGS);
    const comparing = isComparableSearch(state.tags);
    const filtered = narrowed.length > 1;
    // Le filtre des dessins classe par note de lui-même ; la liste de Sakugabooru, par date.
    const order = comparing ? (state.sort === 'new' ? NEWEST : '') : (state.sort === 'best' ? 'order:score' : '');

    // Sans aucun dessin, le bouton ne menait qu'à une page vide, que les robots suivaient aussi.
    const [clips, total, drawn, canCompare] = await Promise.all([
        getClips([...narrowed, order].filter(Boolean).join(' '), state.page, PAGE_SIZE, 3600).catch(() => []),
        getClipCount(narrowed.join(' ')),
        drawings ? null : getClipCount([...narrowed.filter(t => t !== `-${DRAWINGS}` && t !== COMPARABLE), DRAWINGS].join(' ')),
        comparing || hasComparable(narrowed.filter(t => t !== DRAWINGS).join(' ')).catch(() => true),
    ]);
    const last = total === null ? undefined : Math.max(1, Math.min(MAX_PAGE, Math.ceil(total / PAGE_SIZE)));
    const go = (change: Partial<ListState>) => listHref(basePath, { ...state, page: 1, ...change });

    return (
        <>
            <div className="flex flex-col lg:flex-row items-start lg:items-end justify-between gap-6 mb-8">
                <div className="min-w-0">
                    <h1 className="text-4xl md:text-6xl font-bold tracking-tight leading-[1.02] text-foreground">{title}</h1>
                    {subtitle}
                </div>
                <TagSearch
                    tags={state.tags}
                    basePath={basePath}
                    param="tags"
                    keep={query({ ...state, page: 1 }, false)}
                    withoutAnime={!withAnime}
                    own={tag}
                    {...(!withAnime && hasSeasons(tag) && { hint: <>Type a technique, or a season like <span className="text-foreground">s2</span>.</> })}
                    placeholder={withAnime ? 'Search a tag or anime...' : 'Search a tag: car, fire, impact frames...'}
                />
            </div>

            <div className="mb-10 space-y-4">
                {top}
                {!withAnime && <SeasonBar tag={tag} tags={state.tags} href={part => partHref(part, query({ sort: state.sort, tags: state.tags.filter(t => !isSeasonTag(t)) }))} />}
                <div className="sm:flex items-center gap-4">
                    <p className="w-16 shrink-0 mb-2 sm:mb-0 text-sm text-muted-foreground">Sort</p>
                    <div className="flex flex-wrap items-center gap-2">
                        {/* Même choix, dans le même ordre, que sur la page Clips. */}
                        <SortToggle
                            selected={state.sort === 'new' ? 0 : 1}
                            choices={[{ label: 'Newest', href: go({ sort: 'new' }) }, { label: 'Top rated', href: go({ sort: 'best' }) }]}
                        />
                        {/* Compte illisible (null) : on laisse le bouton. */}
                        {(drawn !== 0 || canCompare) && (
                            <>
                                <span className="mx-1 h-5 w-px bg-border" aria-hidden="true" />
                                {drawn !== 0 && <Link href={go({ tags: drawings ? state.tags.filter(t => t !== DRAWINGS) : [...state.tags.filter(t => t !== `-${DRAWINGS}` && t !== COMPARABLE), DRAWINGS] })} prefetch={false} scroll={false} aria-current={drawings ? 'true' : undefined} className={drawings ? CHIP_ON : CHIP_OFF}>
                                    <PendingLabel>Drawings only</PendingLabel>
                                </Link>}
                                {canCompare && <Link href={go({ tags: comparing ? state.tags.filter(t => t !== COMPARABLE) : [...state.tags.filter(t => t !== DRAWINGS && t !== `-${DRAWINGS}`), COMPARABLE] })} prefetch={false} scroll={false} rel="nofollow" aria-current={comparing ? 'true' : undefined} className={comparing ? CHIP_ON : CHIP_OFF}>
                                    <PendingLabel>Compare with drawings</PendingLabel>
                                </Link>}
                            </>
                        )}
                        {total !== null && (
                            <span className="ml-2 text-sm text-muted-foreground">{total.toLocaleString('en-US')} {total === 1 ? 'clip' : 'clips'}</span>
                        )}
                    </div>
                </div>
            </div>

            {clips.length === 0 ? (
                <div className="text-center py-24">
                    {state.page === 1 && <TrackEmpty query={narrowed.join(' ')} />}
                    <h2 className="text-2xl font-bold text-foreground mb-2">No clips found</h2>
                    <p className="text-muted-foreground mb-8">{state.page > 1 && !filtered ? 'You have reached the end of this list.' : 'Try removing a tag.'}</p>
                    <Link href={filtered ? basePath : go({})} className="btn-smooth inline-flex px-7 py-3.5 rounded-full border border-white/15 bg-[#23232C] text-foreground text-sm font-semibold hover:bg-[#2E2E3A] hover:border-white/30">
                        {filtered ? 'Clear search' : 'Back to first page'}
                    </Link>
                </div>
            ) : (
                <>
                    <ReadyFrames clips={clips} />
                    <ClipGrid clips={clips} first />
                    <Pagination page={state.page} hasNext={(comparing || isFull(clips) || hasExceptions([tag])) && (last === undefined || state.page < last)} href={page => listHref(basePath, { ...state, page })} last={last} />
                </>
            )}
        </>
    );
}
