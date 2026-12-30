/**
 * Saisons, films et suites d'un anime (public/anime-parts.json, écrit par scripts/anime-parts.ts).
 * Une partie se cherche par son étiquette (« chainsaw_man_reze-hen »), ou par l'anime et une
 * saison lue dans la source des clips (« my_hero_academia season:2 »).
 */
import { animeHref } from '@/lib/featured-artists';
import { isSeasonTag } from '@/lib/season';

export type AnimePart = [query: string, label: string, count: number];
export type AnimeParts = Record<string, AnimePart[]>;
export interface Family { root: string; parts: AnimePart[] }

const animeOf = (query: string) => query.split(' ')[0]!;

const families = new WeakMap<AnimeParts, Map<string, Family>>();
/** Famille de chaque étiquette. Celle qu'elle résume d'abord, sinon la plus précise qui la contient. */
function familyMap(data: AnimeParts): Map<string, Family> {
    const known = families.get(data);
    if (known) return known;
    const map = new Map<string, Family>();
    const size = ({ parts }: Family) => parts.reduce((sum, [, , count]) => sum + count, 0);
    for (const [root, parts] of Object.entries(data)) {
        const family = { root, parts };
        for (const tag of new Set(parts.map(([query]) => animeOf(query)))) {
            const other = map.get(tag);
            if (!other || size(family) < size(other)) map.set(tag, family);
        }
    }
    for (const [root, parts] of Object.entries(data)) map.set(root, { root, parts });
    families.set(data, map);
    return map;
}

export const familyOf = (data: AnimeParts, tag: string): Family | undefined => familyMap(data).get(tag);

/** Numéro de saison d'une partie : « Season 4 (Final) » → 4. */
export const seasonNumber = ([, label]: AnimePart) => Number(/^Season (\d+)/.exec(label)?.[1] ?? 0);

/** Partie affichée par ces étiquettes. */
export const currentPart = (family: Family, tag: string, tags: string[]): string => [tag, ...tags.filter(isSeasonTag)].join(' ');

/** Page d'une partie : sa propre page d'anime, ou celle de l'anime limitée à une saison. */
export function partHref(query: string, keep: Record<string, string> = {}): string {
    const [anime, season] = query.split(' ');
    const params = new URLSearchParams({ ...keep, ...(season && { tags: [season, keep.tags].filter(Boolean).join(' ') }) }).toString();
    return animeHref(anime!) + (params ? `?${params}` : '');
}

/**
 * Ce qu'un studio peut couvrir à partir d'un clip : une saison, ou tout l'anime. « series » : ses anime, et sa saison si on la connaît.
 * La première est la plus sûre ; il n'y en a pas (« sure » faux) si l'anime a plusieurs saisons et que le clip ne dit pas la sienne.
 */
export function studioWorks(data: AnimeParts, series: string): { works: AnimePart[]; sure: boolean } {
    const list = series.split(' ').filter(Boolean);
    const season = list.find(isSeasonTag);
    const named = list.filter(tag => !isSeasonTag(tag));
    // « naruto_series » rassemble des anime parfois faits par plusieurs studios.
    const exact = named.filter(tag => !tag.endsWith('_series'));
    const works = (exact.length ? exact : named).map(anime => {
        const parts = familyOf(data, anime)?.parts ?? [];
        const whole = parts.find(([query]) => query === anime);
        const seasons = parts.filter(([query]) => query.startsWith(`${anime} `));
        // Le clip dit sa saison, mais notre liste ne la connaît pas : on la propose quand même.
        const missing = season && !whole && !seasons.some(([query]) => query === `${anime} ${season}`);
        return { whole: [anime, '', whole?.[2] ?? 0] satisfies AnimePart as AnimePart, seasons, extra: missing ? [[`${anime} ${season}`, '', 0] satisfies AnimePart as AnimePart] : [] };
    }).sort((a, b) => Number(a.seasons.length > 0) - Number(b.seasons.length > 0) || b.whole[0].length - a.whole[0].length);
    const first = works[0];
    // « #05 » est la saison 1, ou un anime qui n'en a qu'une : sans saison connue, c'est tout l'anime.
    const own = first && [...first.seasons, ...(season === 'season:1' && !first.seasons.length ? [] : first.extra)].find(([query]) => query.split(' ')[1] === season);
    const all = works.flatMap(({ whole, seasons, extra }) => [whole, ...seasons, ...extra]);
    if (first?.seasons.length) all.push(all.shift()!);
    return { works: own ? [own, ...all.filter(part => part !== own)] : all, sure: Boolean(first && (own || !first.seasons.length)) };
}
