/**
 * Accès à l'API Sakugabooru, côté serveur uniquement.
 * Les pages appellent ces fonctions pendant le rendu : le navigateur reçoit
 * directement le HTML rempli, sans aller-retour supplémentaire.
 */
import { getCloudflareContext } from '@opennextjs/cloudflare';
import { cache } from 'react';
import hiddenAnime from '@/data/hidden-anime.json';
import { addedTagsOf, studiosOf, type AddedTags, type StudioWork } from '@/lib/clip-tags';
import { readCredits, unknownNames, type Credit, type Nicknames } from '@/lib/credits';
import { cachedFetch, fetchWithRetry, PAUSED, remembered } from '@/lib/edge-cache';
import { EXCEPT } from '@/lib/franchises';
import { keepIncomplete } from '@/lib/incomplete';
import { findPosted } from '@/lib/posted-clips';
import { prettyTag } from '@/lib/pretty-tag';
import { frameUrl, imageUrl, smallUrl, videoUrl } from '@/lib/proxy';
import { isRemoved } from '@/lib/removed';
import { isFirstSeason, isSeasonTag, seasonOf } from '@/lib/season';
import { COMPARABLE, isComparableSearch, NEWEST } from '@/lib/comparable';
import { isStagedSearch, STAGED } from '@/lib/staged';
import counted from '@/data/stages.json';
import { SOURCE_HEADERS } from '@/lib/source-headers';
import { drawingStage, MIN_STEPS, STEP_ORDER, STEPS, stepsOf, type Step } from '@/lib/stage';
import type { ArtistTag, ClipCardData, ClipDetail, ClipVersion, SakugabooruPost, TagType } from '@/app/type/sakugabooru';

const API = 'https://www.sakugabooru.com';
const VIDEO_EXTS = new Set(['mp4', 'webm', 'mov']);

/** Image nette et légère pour un dessin fixe ; sinon la miniature de Sakugabooru. */
function posterUrl(post: SakugabooruPost): string {
    const still = !VIDEO_EXTS.has(post.file_ext) && post.file_ext !== 'gif';
    return (still && smallUrl(post.sample_url ?? post.file_url)) || imageUrl(post.preview_url);
}

export { prettyTag };

export const PAGE_SIZE = 18;
/** Y a-t-il sans doute une page suivante ? Une page pleine a parfois quelques trous : clips sans fichier, ou retirés du site. */
export const isFull = (clips: unknown[]) => clips.length > PAGE_SIZE * 0.8;
/** Clips tout public ; puis les mêmes, sans les documents de production. */
export const SAFE = 'rating:s';
export const SAFE_TAGS = `${SAFE} -production_materials`;

type TagTypes = Record<string, TagType>;

/** Pages de 100 clips lues, au plus, pour trouver la première saison. */
const FIRST_SEASON_PAGES = 12;

/** Sakugabooru n'a pas répondu : la page en cours ne sera pas gardée longtemps. */
function markIncomplete() {
    try {
        keepIncomplete(getCloudflareContext().ctx);
    } catch {
        // Hors de Cloudflare : aucune page n'est gardée.
    }
}

/** « revalidate » à 0 : toujours demandé à Sakugabooru, et gardé nulle part. */
async function api<T>(path: string, params: Record<string, string | number>, revalidate: number): Promise<T> {
    const query = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]));
    const url = `${API}/${path}?${query}`;
    const res = await (revalidate ? cachedFetch(url, revalidate, { headers: SOURCE_HEADERS }) : fetchWithRetry(url, { headers: SOURCE_HEADERS })).catch((error: unknown) => { markIncomplete(); throw error; });
    if (!res.ok) {
        markIncomplete();
        throw new Error(`Sakugabooru ${path}: HTTP ${res.status}${res.statusText === PAUSED ? ` (${PAUSED})` : ''}`);
    }
    return res.json() as Promise<T>;
}

/** Clip retiré du site ? « clip » : son numéro, ou l'adresse d'un de ses fichiers. */
export function isGone(clip: number | string): boolean {
    try {
        return isRemoved(getCloudflareContext().ctx, clip);
    } catch {
        // Hors de Cloudflare, la liste n'est pas lue.
        return false;
    }
}

async function getPosts(tags: string, limit: number, page: number, revalidate: number) {
    const data = await api<{ posts?: SakugabooruPost[]; tags?: TagTypes }>(
        'post.json',
        // include_tags renvoie le type de chaque tag : c'est ce qui permet de
        // distinguer l'animateur de la série, et de la personne qui a uploadé.
        { limit, page, tags, api_version: 2, include_tags: 1 },
        revalidate
    );
    return { posts: (data.posts ?? []).filter(post => post.file_url && !isGone(post.id)), types: data.tags ?? {} };
}

/** Étiquettes ajoutées par les visiteurs. Vide hors de Cloudflare. */
export function getAddedTags(): AddedTags {
    try {
        return addedTagsOf(getCloudflareContext().ctx);
    } catch {
        return addedTagsOf({});
    }
}

/** Filtres de recherche, que seul Sakugabooru sait lire (« order:score »). */
const FILTER = /^-?(order|date|rating|source|id|vote|parent|season|sort):/;
/** Pages de 100 clips lues au plus pour les saisons d'un studio. */
const STUDIO_PAGES = 5;
/** Une recherche qui nomme trop d'anime serait refusée. */
const MAX_WORKS = 100;
/** Clips lus au plus pour les étiquettes des visiteurs, les plus récents d'abord. */
const MAX_ADDED = 1_000;
interface Found { posts: SakugabooruPost[]; types: TagTypes }

const worksOf = (tag: string): readonly StudioWork[] => getAddedTags().studios.get(tag) ?? [];
const wholeAnime = (tag: string) => worksOf(tag).filter(({ season }) => season === null).map(({ anime }) => anime).slice(0, MAX_WORKS);

/** Franchises de ce studio où d'autres ont fait des séries (lib/franchises.ts). */
const franchisesOf = (tag: string) => wholeAnime(tag).filter(anime => Object.hasOwn(EXCEPT, anime));
/** Cette recherche demande-t-elle un tel studio ? Ses pages ont alors un peu moins de clips que demandé. */
export const hasExceptions = (tags: string[]): boolean => tags.some(tag => franchisesOf(tag).length > 0);

/**
 * La même recherche pour Sakugabooru, qui ne connaît pas les studios : « studio_ghibli » → « ~ponyo ~arrietty ». Un seul studio à la fois.
 * Il refuse plus de 6 exclusions : un studio écarté, ou les exceptions d'une franchise, le sont donc ici, après sa réponse (onlyAsked).
 */
function forSource(search: string): string {
    const list = search.split(' ').filter(Boolean);
    const studio = list.find(tag => wholeAnime(tag).length);
    return list.flatMap(tag => (tag === studio ? wholeAnime(tag).map(anime => `~${anime}`) : [tag])).join(' ');
}

/** Clips des saisons d'un studio, que Sakugabooru ne cherche que saison par saison. « others » : le reste de la recherche. */
async function getSeasons(studio: string, others: string[], filters: string[]): Promise<Found[]> {
    const seasons = Map.groupBy(worksOf(studio).filter(({ season }) => season !== null), ({ season }) => season!);
    const rating = filters.filter(tag => /^-?rating:/.test(tag)).join(' ');
    // Un seul filtre de source à la fois : une autre saison demandée est vérifiée ensuite.
    const rest = [...others, ...filters.filter(tag => !tag.startsWith('source:'))].join(' ');
    return (await Promise.all([...seasons].map(async ([season, works]): Promise<Found[]> => {
        const readAll = async (query: string) => {
            const pages: Found[] = [];
            while (pages.length < STUDIO_PAGES && (pages.at(-1)?.posts.length ?? 100) >= 95) pages.push(await getPosts(query, 100, pages.length + 1, 21_600));
            return pages;
        };
        // Sans autre saison, la première est tout l'anime.
        if (season === 1) return (await Promise.all(works.map(async ({ anime }) => {
            const first = await getFirstSeason(`${anime} ${rating}`.trim());
            return first ? [first] : readAll(`${anime} ${rest}`.trim());
        }))).flat();
        return readAll(withSource(`${works.slice(0, MAX_WORKS).map(({ anime }) => `~${anime}`).join(' ')} ${rest}`.trim(), season));
    }))).flat();
}

/**
 * Clips qu'une recherche trouve seulement grâce aux étiquettes des visiteurs. Sakugabooru ne les connaît pas : on lui demande
 * ces clips par leur numéro, puis on compare leurs étiquettes ici.
 */
const getAddedPosts = cache(async (search: string): Promise<Found> => {
    const all = getAddedTags();
    const { byTag } = all;
    const list = search.split(' ').filter(Boolean);
    const plain = list.filter(tag => !FILTER.test(tag));
    const wanted = plain.filter(tag => !tag.startsWith('-'));
    const refused = plain.filter(tag => tag.startsWith('-')).map(tag => tag.slice(1));
    const ids = [...new Set(wanted.flatMap(tag => [...byTag.get(tag)?.clips ?? []]))].sort((a, b) => b - a).slice(0, MAX_ADDED);
    const studio = wanted.find(tag => worksOf(tag).length);
    if (!ids.length) return { posts: [], types: {} };
    const filters = list.filter(tag => FILTER.test(tag) && !tag.startsWith('order:')).join(' ');
    const chunks = Array.from({ length: Math.ceil(ids.length / 100) }, (_, i) => ids.slice(i * 100, (i + 1) * 100));
    const others = plain.filter(tag => tag !== studio && !byTag.has(tag.replace(/^-/, '')));
    const [tagged, seasons] = await Promise.all([
        Promise.all(chunks.map(chunk => getPosts(`id:${chunk.join(',')} ${filters}`.trim(), 100, 1, 21_600))),
        studio ? getSeasons(studio, others, list.filter(tag => FILTER.test(tag))) : [],
    ]);
    const results = [...tagged, ...seasons];
    const season = /(?:^| )source:\*(\(S\d+)\*/.exec(search)?.[1];
    const whole = new Set(studio ? wholeAnime(studio) : []);
    const seen = new Set<number>();
    return {
        types: Object.assign({}, ...results.map(result => result.types)) as TagTypes,
        posts: results.flatMap(result => result.posts).filter(post => {
            const own = new Set(post.tags.split(' '));
            const studios = studiosOf(all, [...own], post.source ?? '');
            const has = (tag: string) => own.has(tag) || Boolean(byTag.get(tag)?.clips.has(post.id)) || studios.includes(tag);
            const isNew = !seen.has(post.id) && (!season || post.source?.includes(season));
            seen.add(post.id);
            // S'il les a toutes chez Sakugabooru, sa recherche le donne déjà.
            return isNew && wanted.every(has) && !refused.some(has) && !wanted.every(tag => own.has(tag) || (tag === studio && [...whole].some(anime => own.has(anime))));
        }),
    };
});

/** « -sasuke » écarte aussi les clips que les visiteurs ont étiquetés ainsi, et « sunrise » ceux de Gundam qu'un autre studio a faits. */
function onlyAsked(posts: SakugabooruPost[], search: string): SakugabooruPost[] {
    const all = getAddedTags();
    const tags = search.split(' ');
    const refused = tags.flatMap(tag => (tag.startsWith('-') && all.byTag.has(tag.slice(1)) ? [tag.slice(1)] : []));
    const wanted = tags.filter(tag => franchisesOf(tag).length);
    if (!refused.length && !wanted.length) return posts;
    return posts.filter(post => {
        const studios = studiosOf(all, post.tags.split(' '), post.source ?? '');
        const has = (tag: string) => Boolean(all.byTag.get(tag)?.clips.has(post.id)) || studios.includes(tag);
        return wanted.every(has) && !refused.some(has);
    });
}

/** Clips postés sur le site, sous la même forme que ceux de Sakugabooru. Leur note : leurs likes. */
const cards = new WeakMap<SakugabooruPost, ClipCardData>();
async function getPostedPosts(search: string): Promise<SakugabooruPost[]> {
    const clips = await findPosted(search).catch(() => {
        markIncomplete();
        return [];
    });
    return clips.map(({ id, at, tags, card, row }) => {
        const post: SakugabooruPost = { id, tags: tags.join(' '), created_at: at, author: row.name, source: row.source, score: row.likes, file_size: row.size, file_ext: 'mp4', file_url: card.videoSrc, rating: 's', width: row.width, height: row.height };
        cards.set(post, card);
        return post;
    });
}

/** Ce que Sakugabooru ne donne pas pour cette recherche : les clips étiquetés par les visiteurs, et ceux qu'ils ont postés. */
const getExtras = cache(async (search: string) => {
    const [added, posted] = await Promise.all([getAddedPosts(search), getPostedPosts(search)]);
    return { added, posted, count: added.posts.length + posted.length };
});

const timeOf = ({ created_at: at }: SakugabooruPost) => (typeof at === 'number' ? at : Date.parse(at) / 1000);

/**
 * Une page de recherche, avec à leur place les clips venus des visiteurs. Elle peut en avoir un peu plus que les autres.
 * Après la dernière page de Sakugabooru, ceux qui restent ont les leurs.
 */
async function getMixed(search: string, page: number, limit: number, revalidate: number): Promise<Found> {
    const read = (number: number) => getPosts(forSource(search), limit, number, revalidate);
    const [asked, { added, posted, count }] = await Promise.all([read(page), getExtras(search)]);
    if (!count) return { posts: onlyAsked(asked.posts, search), types: asked.types };

    // La page de Sakugabooru où se placer : celle demandée, ou la dernière qui a des clips.
    let [at, found] = [page, asked];
    for (let back = Math.ceil(count / limit) + 1; at > 0 && !found.posts.length; at--) {
        if (at > 1 && --back < 0) return { posts: [], types: asked.types };
        if (at > 1) found = await read(at - 1);
    }
    const before = at > 1 ? (await read(at - 1)).posts.at(-1) : undefined;
    const last = found.posts.at(-1);
    const best = search.split(' ').includes('order:score');
    // Par date, un clip posté vient juste après ceux de Sakugabooru mis en ligne avant lui. Par note, selon ses likes ; sans aucun, à la fin.
    const known = [...(before ? [before] : []), ...found.posts, ...added.posts];
    const ranks = new Map(posted.map(post => [post, best ? post.score || -1 : Math.max(-1, ...known.filter(other => timeOf(other) <= post.created_at).map(other => other.id + 0.5))]));
    const rank = (post: SakugabooruPost) => ranks.get(post) ?? (best ? post.score : post.id);
    const sorted = (list: SakugabooruPost[]) => list.toSorted((a, b) => rank(b) - rank(a) || timeOf(b) - timeOf(a) || b.id - a.id);
    const extras = [...added.posts, ...posted].filter(post => !before || rank(post) < rank(before));
    const all = (list: SakugabooruPost[]) => sorted([...onlyAsked(found.posts, search), ...list]);
    const cut = (list: SakugabooruPost[], index: number) => list.slice(index * limit, (index + 1) * limit);
    const types = { ...added.types, ...found.types };

    const full = found.posts.length >= limit;
    // Rien que des clips de visiteurs, ou la suite d'une page déjà pleine.
    if (!last) return { posts: cut(sorted(extras), page - 1), types };
    if (at < page && full) return { posts: cut(sorted(extras.filter(post => rank(post) < rank(last))), page - at - 1), types };
    const isLast = at < page || (!full && !(await read(page + 1)).posts.length);
    return { posts: isLast ? cut(all(extras), page - at) : all(extras.filter(post => rank(post) >= rank(last))), types };
}

/** Anime le plus présent parmi les clips que les visiteurs ont étiquetés ainsi. */
export async function getAddedSeries(search: string): Promise<string | null> {
    const { posts, types } = await getAddedPosts(search);
    const counts = new Map<string, number>();
    for (const post of posts) {
        const { seriesTag } = describe(post, types);
        if (seriesTag) counts.set(seriesTag, (counts.get(seriesTag) ?? 0) + 1);
    }
    return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

function describe(post: SakugabooruPost, types: TagTypes) {
    const tags = post.tags.split(' ').filter(Boolean);
    const animators = tags.filter(t => types[t] === 'artist' && t !== 'artist_unknown');
    const series = tags.filter(t => types[t] === 'copyright');
    // « kekkai_sensen » est plus précis que « kekkai_sensen_series »
    const seriesTag = series.find(t => !t.endsWith('_series')) ?? series[0];
    const mainSeries = seriesTag?.replace(/_series$/, '');
    const animatorNames = animators.map(prettyTag).join(', ');
    const title = mainSeries
        ? prettyTag(mainSeries)
        : animatorNames || tags.filter(t => t !== 'animated' && t !== 'artist_unknown').slice(0, 3).map(prettyTag).join(', ') || 'Animation clip';
    return { tags, title, animators: animatorNames, seriesTag };
}

/** Étapes connues de chaque clip (scripts/stages.ts). */
const STEPS_OF = new Map(Object.entries(counted.steps).flatMap(([names, ids]) => {
    const steps = names.split(' ') as Step[];
    return ids.map(id => [id, steps] as const);
}));
const stageNames = (steps: Step[]) => [...steps, 'finished' as const].map(step => STEPS[step].label);

/** Ce que montre un clip : ses étapes jusqu'à l'image finie ou, pour un dessin, la sienne. */
function stagesOf({ id, tags }: SakugabooruPost): string[] {
    const own = drawingStage(tags.split(' '));
    return own ? [own] : stageNames(STEPS_OF.get(id) ?? []);
}

function toCard(post: SakugabooruPost, types: TagTypes): ClipCardData {
    const posted = cards.get(post);
    if (posted) return { ...posted, stages: stagesOf(post) };
    const { title, animators } = describe(post, types);
    const isVideo = VIDEO_EXTS.has(post.file_ext);
    return {
        id: post.id,
        title,
        animators,
        score: post.score,
        isVideo,
        videoSrc: isVideo ? videoUrl(post.file_url) : '',
        frame: isVideo ? frameUrl(post.file_url) : '',
        poster: posterUrl(post),
        explicit: post.rating === 'e',
        comparable: Boolean(post.parent_id || post.has_children),
        stages: stagesOf(post),
    };
}

/** « my_hero_academia season:2 » → les clips dont la source dit « (S2 ». Sakugabooru n'accepte qu'un seul filtre de source. */
function splitSeason(tags: string): { season: number | null; others: string } {
    const list = tags.split(' ').filter(Boolean);
    const season = list.find(isSeasonTag);
    return { season: season ? seasonOf(season) : null, others: list.filter(tag => !isSeasonTag(tag.replace(/^-/, ''))).join(' ') };
}

const withSource = (others: string, season: number) => `${others} source:*(S${season}*`;

const withoutOrder = (tags: string) => tags.split(' ').filter(tag => !tag.startsWith('order:')).join(' ');

/** Première saison, les mieux notés d'abord : rien ne la marque, on garde donc les épisodes où aucune autre saison n'est écrite. Null si l'anime n'en marque aucune : il n'a alors qu'une saison. */
const getFirstSeason = cache(async (others: string) => {
    const marked = await getClipCount(withSource(others, 2));
    if (!marked) return null;
    const total = await getClipCount(`${others} source:#*`) ?? 0;
    const pages = Math.min(FIRST_SEASON_PAGES, Math.ceil(total / 100));
    const results = await Promise.all(Array.from({ length: pages }, (_, i) => getPosts(`${others} source:#* order:score`, 100, i + 1, 21_600)));
    return {
        posts: results.flatMap(result => result.posts).filter(post => isFirstSeason(post.source ?? '')),
        types: Object.assign({}, ...results.map(result => result.types)) as TagTypes,
    };
});

/** Pages de 100 dessins lues pour le filtre : de quoi remplir des dizaines de pages. */
const DRAWING_PAGES = 10;
/** Le résultat est gardé : sinon chaque page de recherche, même vue par un robot, relit des centaines de clips. */
const COMPARABLE_SECONDS = 21_600;

/**
 * Ce que le filtre cherche : les dessins d'une recherche, et ce qu'on demande aux clips qu'ils accompagnent. On n'en lit que
 * les premiers : ils arrivent donc déjà dans l'ordre voulu, sinon un clip récent, encore peu noté, n'y serait jamais.
 */
function comparableQuery(search: string) {
    const list = search.split(' ').filter(Boolean);
    const { season, others } = splitSeason(list.filter(tag => tag !== COMPARABLE && tag !== NEWEST && !/^-?production_materials$/.test(tag)).join(' '));
    const wanted = withoutOrder(others);
    const newest = list.includes(NEWEST);
    return {
        newest,
        since: /date:>=(\S+)/.exec(wanted)?.[1],
        drawings: `${season && season > 1 ? withSource(wanted, season) : wanted} production_materials${newest ? '' : ' order:score'}`,
    };
}

/** Animations terminées dont un de ces dessins animés est l'enfant : presque tous les dessins sont rangés ainsi. */
async function getFinished(drawings: SakugabooruPost[]) {
    const moving = drawings.filter(post => post.parent_id && (VIDEO_EXTS.has(post.file_ext) || post.file_ext === 'gif'));
    const ids = [...new Set(moving.map(post => post.parent_id!))];
    const chunks = Array.from({ length: Math.ceil(ids.length / 100) }, (_, i) => ids.slice(i * 100, (i + 1) * 100));
    const results = await Promise.all(chunks.map(chunk => getPosts(`id:${chunk.join(',')}`, 100, 1, 21_600)));
    // Parfois le parent est lui aussi un dessin.
    return results.flatMap(result => result.posts).filter(post => VIDEO_EXTS.has(post.file_ext) && !drawingStage(post.tags.split(' ')));
}

/**
 * Clips qu'on peut comparer à leurs dessins, les mieux notés ou les plus récents d'abord. On part
 * des dessins, puisque Sakugabooru ne sait pas chercher ça.
 */
const getComparableIds = cache((search: string) => remembered(`comparable-list ${search}`, COMPARABLE_SECONDS, async (): Promise<number[]> => {
    const { newest, since, drawings } = comparableQuery(search);
    const read = (page: number) => getPosts(drawings, 100, page, 21_600).then(result => result.posts);
    const first = await read(1);
    const rest = first.length < 100 ? [] : await Promise.all(Array.from({ length: DRAWING_PAGES - 1 }, (_, i) => read(i + 2)));
    let clips = await getFinished([first, ...rest].flat());
    // Une période : des dessins récents peuvent accompagner un vieux clip.
    if (since) clips = clips.filter(post => new Date(typeof post.created_at === 'number' ? post.created_at * 1000 : post.created_at) >= new Date(since));
    return clips.sort((a, b) => (newest ? b.id - a.id : b.score - a.score)).map(post => post.id);
}));

/** Y a-t-il de quoi montrer ? Sans lire toutes les pages quand la première suffit à répondre. */
export const hasComparable = cache((search: string) => remembered(`has-comparable ${search}`, COMPARABLE_SECONDS, async (): Promise<boolean> => {
    const { since, drawings } = comparableQuery(search);
    if (!since) {
        const { posts } = await getPosts(drawings, 100, 1, 21_600);
        if ((await getFinished(posts)).length) return true;
        if (posts.length < 100) return false;
    }
    return (await getComparableIds(search)).length > 0;
}));

async function getComparable(search: string, page: number, limit: number): Promise<ClipCardData[]> {
    return getByIds((await getComparableIds(search)).slice((page - 1) * limit, page * limit));
}

/** Pages de 100 dessins lues au plus depuis le comptage : il en arrive environ 1 500 par an. */
const NEW_PAGES = 20;

/** Clips à plusieurs étapes, et étapes des clips que des dessins arrivés depuis le comptage ont complétés. */
const getStaged = cache(() => remembered('stages', COMPARABLE_SECONDS, async (): Promise<{ staged: number[]; changed: [number, Step[]][] }> => {
    const fresh: SakugabooruPost[] = [];
    for (let page = 1; page <= NEW_PAGES; page++) {
        const { posts } = await getPosts(`production_materials id:>${counted.last}`, 100, page, COMPARABLE_SECONDS);
        // Une page peut être incomplète : les fichiers supprimés en sont retirés. Seule une page vide est la fin.
        if (!posts.length) break;
        fresh.push(...posts);
    }
    const families = Map.groupBy(fresh.filter(post => post.parent_id), post => post.parent_id!);
    const changed = [...families].flatMap(([id, posts]): [number, Step[]][] => {
        const found = new Set([...STEPS_OF.get(id) ?? [], ...stepsOf(posts.map(({ id: file, tags }) => ({ id: file, tags: tags.split(' ') }))).values()]);
        return found.size ? [[id, STEP_ORDER.filter(step => found.has(step))]] : [];
    });
    const known = new Set(counted.staged);
    const ids = changed.filter(([id, steps]) => steps.length + 1 >= MIN_STEPS && !known.has(id)).map(([id]) => id);
    const chunks = Array.from({ length: Math.ceil(ids.length / 100) }, (_, i) => ids.slice(i * 100, (i + 1) * 100));
    const parents = await Promise.all(chunks.map(chunk => getPosts(`id:${chunk.join(',')} rating:s`, 100, 1, COMPARABLE_SECONDS)));
    const finished = parents.flatMap(({ posts }) => posts).filter(post => VIDEO_EXTS.has(post.file_ext) && !drawingStage(post.tags.split(' ')));
    return { staged: [...counted.staged, ...finished.map(({ id }) => id)], changed };
}).catch(() => ({ staged: counted.staged, changed: [] })));

/** Avec les dessins arrivés depuis le comptage. */
async function withNewStages(clips: ClipCardData[]): Promise<ClipCardData[]> {
    const changed = new Map((await getStaged()).changed);
    return clips.map(clip => {
        const steps = changed.get(clip.id);
        // Un dessin garde le nom de son étape.
        return steps && clip.stages?.at(-1) === STEPS.finished.label ? { ...clip, stages: stageNames(steps) } : clip;
    });
}

/** Ceux d'une recherche, les plus récents ou les mieux notés d'abord. */
const getStagedIds = cache((search: string) => remembered(`staged-list ${search}`, COMPARABLE_SECONDS, async (): Promise<number[]> => {
    const list = search.split(' ').filter(tag => tag && ![STAGED, COMPARABLE, NEWEST].includes(tag) && !/^-?production_materials$/.test(tag));
    const { season, others } = splitSeason(list.join(' '));
    const wanted = withoutOrder(season && season > 1 ? withSource(others, season) : others);
    const best = list.includes('order:score');
    const { staged: ids } = await getStaged();
    if (!wanted && !best) return ids.toSorted((a, b) => b - a);
    const chunks = Array.from({ length: Math.ceil(ids.length / 100) }, (_, i) => ids.slice(i * 100, (i + 1) * 100));
    const results = await Promise.all(chunks.map(chunk => getPosts(`id:${chunk.join(',')} ${wanted}`.trim(), 100, 1, COMPARABLE_SECONDS)));
    return results.flatMap(({ posts }) => posts).sort((a, b) => (best && b.score - a.score) || b.id - a.id).map(({ id }) => id);
}));

/** Y en a-t-il dans cette recherche ? D'après ses dessins, déjà lus pour « hasComparable ». */
export const hasStaged = cache(async (search: string): Promise<boolean> => {
    if (!search) return true;
    const { posts } = await getPosts(comparableQuery(search).drawings, 100, 1, COMPARABLE_SECONDS);
    const known = new Set((await getStaged()).staged);
    if (posts.some(post => post.parent_id && known.has(post.parent_id))) return true;
    return posts.length >= 100 && (await getStagedIds(search)).length > 0;
});

/** Ces clips-là, dans cet ordre, au plus 100. « filter » : le même langage que la recherche. */
export async function getByIds(ids: number[], filter = ''): Promise<ClipCardData[]> {
    if (!ids.length) return [];
    const { posts, types } = await getPosts(`id:${ids.join(',')} ${filter}`.trim(), ids.length, 1, 21_600);
    const byId = new Map(posts.map(post => [post.id, post]));
    return withNewStages(ids.flatMap(id => {
        const post = byId.get(id);
        return post ? [toCard(post, types)] : [];
    }));
}

export async function getClips(tags = '', page = 1, limit = PAGE_SIZE, revalidate = 300): Promise<ClipCardData[]> {
    if (isStagedSearch(tags.split(' '))) return getByIds((await getStagedIds(tags)).slice((page - 1) * limit, page * limit));
    if (isComparableSearch(tags.split(' '))) return getComparable(tags, page, limit);
    const { season, others } = splitSeason(tags);
    if (season === 1) {
        // Le même appel que pour compter les clips : les pages de Sakugabooru ne sont lues qu'une fois.
        const first = await getFirstSeason(withoutOrder(others));
        const posts = others.includes('order:score') ? first?.posts : first?.posts.toSorted((a, b) => b.id - a.id);
        if (first && posts) return withNewStages(posts.slice((page - 1) * limit, page * limit).map(p => toCard(p, first.types)));
        return getClips(others, page, limit, revalidate);
    }
    if (season) return getClips(withSource(others, season), page, limit, revalidate);
    const { posts, types } = await getMixed(tags, page, limit, revalidate);
    return withNewStages(posts.map(p => toCard(p, types)));
}

/** Favoris publics d'un compte Sakugabooru, le dernier ajouté d'abord. Là-bas, un favori est un vote de 3. */
export async function getBooruFavorites(name: string, page: number): Promise<{ clips: ClipCardData[]; more: boolean }> {
    const { posts, types } = await getPosts(`vote:3:${name} order:vote`, 100, page, 0);
    // Quelques clips sans fichier manquent parfois à une page pleine.
    return { clips: posts.map(post => toCard(post, types)), more: posts.length >= 90 };
}

/** Étiquettes qui ne disent rien de la scène. */
const VAGUE = new Set(['animated', 'effects', 'artist_unknown', 'presumed', 'tagme', 'production_materials', 'western', 'eastern', 'web', 'remake', 'test', 'screencap']);

/**
 * Étiquettes à ajouter à une recherche, prises dans ses clips les mieux notés : chacune mène donc
 * toujours à des clips. Un anime seulement si la recherche n'en a pas : un clip n'en a qu'un.
 * Sans recherche, ce sont les étiquettes de la semaine.
 */
export const getRelated = cache(async (search: string, hasAnime: boolean): Promise<string[]> => {
    const tags = search.split(' ').filter(Boolean);
    const { season, others } = splitSeason(tags.filter(tag => tag !== COMPARABLE && tag !== STAGED).join(' '));
    const wanted = !others && !season ? `order:score date:>=${daysAgo(PERIODS.week)} ${SAFE_TAGS}`
        : `${season && season > 1 ? withSource(withoutOrder(others), season) : withoutOrder(others)} order:score`;
    const first = season === 1 ? await getFirstSeason(withoutOrder(others)) : null;
    const { posts, types } = first ?? await getMixed(wanted, 1, 100, 21_600);
    const used = new Set(tags.map(tag => tag.replace(/^-/, '')));
    const counts = new Map<string, { clips: number; score: number }>();
    for (const post of posts) {
        const { tags: all, seriesTag } = describe(post, types);
        for (const tag of all) {
            if (used.has(tag) || VAGUE.has(tag) || (types[tag] === 'copyright' && tag !== seriesTag)) continue;
            const { clips, score } = counts.get(tag) ?? { clips: 0, score: 0 };
            counts.set(tag, { clips: clips + 1, score: score + post.score });
        }
    }
    // Présente partout, elle ne trierait rien ; sur un seul clip, elle ne mène pas loin.
    const ranked = [...counts].filter(([, { clips }]) => clips > 1 && clips < posts.length * 0.9).sort((a, b) => b[1].score - a[1].score).map(([tag]) => tag);
    const top = (type: TagType, n: number) => ranked.filter(tag => types[tag] === type).slice(0, n);
    return [...(hasAnime ? [] : top('copyright', 2)), ...top('artist', hasAnime ? 3 : 2), ...top('general', 2)];
});

export interface TrendingSeries {
    tag: string;
    name: string;
    clip: ClipCardData;
}

/** Animes les mieux notés parmi les clips récents : la liste suit donc les sorties. */
export async function getTrendingSeries(tags: string, limit: number): Promise<TrendingSeries[]> {
    const { posts, types } = await getPosts(`order:score ${tags}`, 100, 1, 21_600);
    const bySeries = new Map<string, TrendingSeries & { score: number }>();
    for (const post of posts) {
        const { seriesTag, title } = describe(post, types);
        if (!seriesTag || !VIDEO_EXTS.has(post.file_ext)) continue;
        const entry = bySeries.get(seriesTag);
        // Les clips arrivent triés par note : le premier est le meilleur de la série.
        if (entry) entry.score += post.score;
        else bySeries.set(seriesTag, { tag: seriesTag, name: title, clip: toCard(post, types), score: post.score });
    }
    return [...bySeries.values()].sort((a, b) => b.score - a.score).slice(0, limit)
        .map(({ tag, name, clip }) => ({ tag, name, clip }));
}

export const PERIODS = { week: 7, month: 30 } as const;
export type Period = keyof typeof PERIODS;

export interface Popular {
    tag: string;
    /** Somme des notes de ses clips sur la période. */
    score: number;
    clips: number;
    clip: ClipCardData;
}

const POPULAR_PAGES = { week: 3, month: 6 } as const;

function rank(map: Map<string, Popular>): Popular[] {
    return [...map.values()].sort((a, b) => b.score - a.score);
}

/**
 * Anime et animateurs les plus populaires de la semaine ou du mois : la somme des notes de leurs
 * clips publiés sur la période. Sakugabooru ne compte pas les vues, la note est ce qui s'en approche.
 */
export const getPopular = cache(async (period: Period): Promise<{ series: Popular[]; artists: Popular[] }> => {
    const tags = `order:score date:>=${daysAgo(PERIODS[period])} ${SAFE_TAGS}`;
    const pages = await Promise.all(Array.from({ length: POPULAR_PAGES[period] }, (_, i) => getPosts(tags, 100, i + 1, 21_600).catch(() => null)));
    const series = new Map<string, Popular>();
    const artists = new Map<string, Popular>();
    const add = (map: Map<string, Popular>, tag: string, post: SakugabooruPost, types: TagTypes) => {
        const entry = map.get(tag);
        // Les clips arrivent triés par note : le premier en vidéo sert de vignette.
        if (!entry) map.set(tag, { tag, score: post.score, clips: 1, clip: toCard(post, types) });
        else {
            entry.score += post.score;
            entry.clips += 1;
            if (!entry.clip.isVideo && VIDEO_EXTS.has(post.file_ext)) entry.clip = toCard(post, types);
        }
    };
    for (const page of pages) {
        for (const post of page?.posts ?? []) {
            const { seriesTag, tags: postTags } = describe(post, page!.types);
            if (seriesTag) add(series, seriesTag, post, page!.types);
            for (const name of postTags) {
                if (page!.types[name] === 'artist' && name !== 'artist_unknown') add(artists, name, post, page!.types);
            }
        }
    }
    return { series: rank(series), artists: rank(artists) };
});

/**
 * Toutes les versions d'un même plan, clip demandé compris. Sakugabooru les relie par
 * « parent » et « enfants », mais le parent est tantôt l'animation terminée, tantôt les
 * dessins : on classe donc d'après les tags, jamais d'après ce lien.
 */
async function getVersions(post: SakugabooruPost): Promise<ClipVersion[]> {
    const roots = [post.parent_id, post.has_children && post.id].filter((id): id is number => Boolean(id));
    if (!roots.length) return [];
    const families = await Promise.all(roots.map(id => getPosts(`parent:${id}`, 40, 1, 3600).catch(() => null)));
    const versions = new Map<number, ClipVersion>();
    const tags = new Map<number, string[]>();
    for (const family of families) {
        for (const member of family?.posts ?? []) {
            const card = toCard(member, family!.types);
            tags.set(member.id, member.tags.split(' '));
            versions.set(member.id, {
                ...card,
                width: member.width,
                height: member.height,
                stage: drawingStage(member.tags.split(' ')),
                imageSrc: imageUrl(member.sample_url ?? member.file_url),
                fullSrc: imageUrl(member.file_url),
                movingSrc: card.videoSrc || (member.file_ext === 'gif' ? videoUrl(member.file_url) : ''),
                fileUrl: member.file_url ?? '',
                fileSize: member.file_size,
                ext: member.file_ext,
            });
        }
    }
    const list = [...versions.values()].sort((a, b) => b.score - a.score);
    if (list.every(version => version.stage)) return versions.size > 1 ? list : [];
    const steps = stepsOf(list.filter(version => version.stage).map(({ id }) => ({ id, tags: tags.get(id)! })));
    if (new Set(steps.values()).size + 1 < MIN_STEPS) return versions.size > 1 ? list : [];
    return list.map(version => {
        const step = version.stage ? steps.get(version.id) : 'finished';
        // Le même nom partout, sauf pour un dessin déjà montré à côté de l'image finie.
        return step ? { ...version, step, stage: version.stage && (version.stage === 'Comparison' ? version.stage : STEPS[step].label) } : version;
    });
}

export const getClip = cache(async (id: string): Promise<ClipDetail | null> => {
    if (!/^\d{1,9}$/.test(id)) return null;
    const { posts, types } = await getPosts(`id:${id}`, 1, 1, 3600);
    const post = posts[0];
    if (!post) return null;
    const { tags } = describe(post, types);
    const versions = await getVersions(post);
    return {
        ...toCard(post, types),
        tags: tags.map(name => ({ name, type: types[name] ?? 'general' })),
        presumed: tags.includes('presumed'),
        uploader: post.author,
        source: post.source ?? '',
        createdAt: post.created_at,
        width: post.width,
        height: post.height,
        ext: post.file_ext,
        fileSize: post.file_size,
        fileUrl: post.file_url ?? '',
        imageSrc: imageUrl(post.sample_url ?? post.file_url),
        fullSrc: imageUrl(post.file_url),
        rating: post.rating,
        versions,
    };
});

/** Surnoms cherchés au plus pour un clip, et animateurs dont on cherche la fiche. */
const MAX_NICKNAMES = 4;
const MAX_LOOKUPS = 10;

/** Les commentaires utilisent des surnoms (« hone » : Sota Shigetsugu), que Sakugabooru connaît. */
async function findNicknames(said: string[], artists: string[]): Promise<Nicknames> {
    type ArtistRecord = { id: number; name: string; alias_id: number | null };
    const search = (name: string) => api<ArtistRecord[]>('artist.json', { name }, 604_800).catch(() => []);
    const [own, found] = await Promise.all([
        Promise.all(artists.slice(0, MAX_LOOKUPS).map(async artist => (await search(artist)).find(record => record.name === artist))),
        Promise.all(said.slice(0, MAX_NICKNAMES).map(async word => [word, (await search(word)).filter(record => record.name.startsWith(word))] as const)),
    ]);
    const credited = new Map(own.flatMap(record => (record ? [[record.id, record.name] as const] : [])));
    return Object.fromEntries(found.flatMap(([word, records]) => {
        const matches = [...new Set(records.flatMap(record => credited.get(record.alias_id ?? record.id) ?? []))];
        return matches.length === 1 ? [[word, matches[0]!]] : [];
    }));
}

/** Qui anime à quel moment, d'après les commentaires de Sakugabooru. Vide si personne ne l'a écrit. */
export async function getCredits(id: number, artists: string[]): Promise<Credit[]> {
    if (artists.length < 2) return [];
    const comments = (await api<{ body: string }[]>('comment.json', { post_id: id }, 86400)).map(comment => comment.body);
    const said = unknownNames(comments, artists);
    return readCredits(comments, artists, said.length ? await findNicknames(said, artists) : {});
}

/** Les autres clips d'un animateur ou d'une série, à proposer sous un clip. */
export async function getMoreFrom(clip: ClipDetail, tag: string): Promise<ClipCardData[]> {
    const clips = await getClips(`${tag} order:score`, 1, 12, 3600);
    return clips.filter(other => other.id !== clip.id && !clip.versions.some(version => version.id === other.id)).slice(0, 6);
}

export async function getTopArtists(page = 1, limit = 60): Promise<ArtistTag[]> {
    const tags = await api<ArtistTag[]>('tag.json', { type: 1, order: 'count', limit, page }, 86400);
    return tags.filter(t => t.name !== 'artist_unknown' && t.count > 0).map(({ name, count }) => ({ name, count }));
}

/** Nombre réel de clips d'un animateur, ou null si l'API ne répond pas. */
export const getTagCount = cache(async (tag: string): Promise<number | null> => {
    try {
        const tags = await api<ArtistTag[]>('tag.json', { name: tag, limit: 50 }, 86400);
        return tags.find(t => t.name === tag)?.count ?? null;
    } catch {
        return null;
    }
});

const KINDS = { artist: [1, 'artist'], anime: [3, 'copyright'] } as const;

/**
 * Résout un slug d'URL (/artists/[id], /anime/[id]) vers un vrai tag Sakugabooru du bon type.
 * Bloque les opérateurs de recherche (ex. `rating:e`, `-animated`) et gère les tags
 * nativement à tirets comme `ryo-timo` en plus des slugs `yutaka-nakamura`.
 */
async function resolveTag(rawSlug: string, kind: keyof typeof KINDS): Promise<{ tag: string; count: number } | null> {
    let decoded: string;
    try {
        decoded = decodeURIComponent(rawSlug).trim();
    } catch {
        return null;
    }
    // Deux-points et barres obliques sont permis (« re:_zero… », « fate/grand_order ») : seul un tag existant, au nom exact et du bon type, est accepté.
    if (!decoded || decoded.length > 100 || /[\s~*]/.test(decoded) || decoded.startsWith('-')) {
        return null;
    }

    const normalized = decoded.toLowerCase();
    const underscoreCandidate = normalized.replace(/-/g, '_');
    const candidates = underscoreCandidate !== normalized ? [underscoreCandidate, normalized] : [normalized];

    for (const candidate of candidates) {
        const tags = await api<ArtistTag[]>('tag.json', { name: candidate, limit: 50 }, 86400);
        const match = tags.find(
            t => t.name === candidate && (KINDS[kind] as readonly (number | string | undefined)[]).includes(t.type) && t.name !== 'artist_unknown' && t.count > 0
        );
        if (match) return { tag: match.name, count: match.count };
    }
    return null;
}

export const resolveArtist = cache((rawSlug: string) => resolveTag(rawSlug, 'artist'));
export const resolveAnime = cache((rawSlug: string) => resolveTag(rawSlug, 'anime'));

/** Anime dont Sakugabooru cache tous les clips : l'étiquette compte des clips, mais aucun n'est visible. */
export const HIDDEN_SERIES = new Set<string>(hiddenAnime);

/** Les anime qui ont le plus de clips sur Sakugabooru. */
export async function getTopSeries(limit: number): Promise<ArtistTag[]> {
    const tags = await api<ArtistTag[]>('tag.json', { type: 3, order: 'count', limit }, 86400);
    return tags.filter(t => t.count > 0 && !HIDDEN_SERIES.has(t.name)).map(({ name, count }) => ({ name, count }));
}

/** Nombre exact de clips d'une recherche (l'API JSON ne le donne pas, la version XML oui). Un studio avec des exceptions compte aussi les leurs : sinon ses dernières pages manqueraient. */
export async function getClipCount(tags: string): Promise<number | null> {
    if (isStagedSearch(tags.split(' '))) return (await getStagedIds(tags).catch(() => null))?.length ?? null;
    if (isComparableSearch(tags.split(' '))) return (await getComparableIds(tags).catch(() => null))?.length ?? null;
    const { season, others } = splitSeason(tags);
    if (season && season > 1) return getClipCount(withSource(others, season));
    if (season) return (await getFirstSeason(withoutOrder(others)).catch(() => null))?.posts.length ?? getClipCount(others);
    try {
        const query = new URLSearchParams({ tags: forSource(tags), limit: '1' });
        const res = await cachedFetch(`${API}/post.xml?${query}`, 3600, { headers: SOURCE_HEADERS });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const match = /<posts count="(\d+)"/.exec(await res.text());
        return match ? Number(match[1]) + (await getExtras(tags)).count : null;
    } catch {
        markIncomplete();
        return null;
    }
}

export function daysAgo(days: number): string {
    return new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
}
