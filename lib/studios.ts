/**
 * Studios, d'après les étiquettes acceptées dans /admin (lib/clip-tags.ts) : Sakugabooru ne les connaît pas.
 * Tout vient de la liste déjà lue pour chaque page ; Sakugabooru ne donne que les images de /studios.
 */
import { cache } from 'react';
import type { ClipCardData } from '@/app/type/sakugabooru';
import { familyOf, partHref, type AnimeParts } from '@/lib/anime-parts';
import type { AddedTags, StudioWork } from '@/lib/clip-tags';
import { studioHref } from '@/lib/featured-artists';
import { capitals, prettyTag } from '@/lib/pretty-tag';
import { getAddedTags, getByIds, getClips } from '@/lib/sakuga';
import { seasonTag } from '@/lib/season';
import data from '@/public/anime-parts.json';

const PARTS = data as unknown as AnimeParts;

/** Noms qui ne s'écrivent pas avec une simple majuscule. */
const NAMES: Record<string, string> = {
    'mappa': 'MAPPA', 'ufotable': 'ufotable', 'olm': 'OLM', 'tms_entertainment': 'TMS Entertainment', 'j.c.staff': 'J.C.Staff', 'p.a._works': 'P.A. Works', 'production_i.g': 'Production I.G', 'comix_wave_films': 'CoMix Wave Films',
    'cloverworks': 'CloverWorks', 'science_saru': 'Science SARU', 'aic': 'AIC', 'aic_asta': 'AIC A.S.T.A.', '8-bit': '8bit', 'cygamespictures': 'CygamesPictures', 'e&g_films': 'E&G Films', 'studio_kai': 'Studio KAI',
    'appp': 'APPP', 'brains_base': 'Brain\'s Base', 'group_tac': 'Group TAC', 'studio_3hz': 'Studio 3Hz', 'synergysp': 'SynergySP', 'c2c': 'C2C', 'hmch': 'HMCH', 'lay-duce': 'Lay-duce', 'lidenfilms': 'LIDENFILMS', 'soigne': 'Soigné', 'm.s.c': 'M.S.C', 'e&h_production': 'E&H Production',
};
export const studioName = (tag: string): string => NAMES[tag] ?? capitals(tag);

/** « /studios/wit-studio » → wit_studio, si ce studio existe. */
export function resolveStudio(slug: string): string | null {
    const wanted = `/studios/${slug.toLowerCase()}`;
    return [...getAddedTags().byTag].find(([tag, { kind }]) => kind === 'studio' && [studioHref(tag), `/studios/${tag}`].some(path => path === wanted || decodeURIComponent(path) === wanted))?.[0] ?? null;
}

const rootOf = ({ anime }: StudioWork) => familyOf(PARTS, anime)?.root ?? anime;

/** Anime d'un studio. Un anime partagé avec un autre studio est montré saison par saison. */
export function studioAnime({ studios }: AddedTags, studio: string): { name: string; href: string }[] {
    const shared = new Set([...studios].flatMap(([tag, works]) => (tag === studio ? [] : works.map(rootOf))));
    const own = Map.groupBy(studios.get(studio) ?? [], rootOf);
    return [...own].flatMap(([root, works]) => (works.length > 1 && !shared.has(root)
        ? [{ name: prettyTag(root.replace(/_series$/, '')), href: partHref(root) }]
        : works.map(({ anime, season }) => ({
            name: prettyTag(anime) + (season === null ? '' : ` Season ${season}`),
            href: partHref(season === null ? anime : `${anime} ${seasonTag(season)}`),
        })))).sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
}

export interface Studio {
    tag: string;
    /** Nombre d'anime ; 0 si seuls des clips isolés portent son nom. */
    anime: number;
    clips: number;
    /** Son clip le mieux noté parmi ceux où il a été ajouté. */
    clip: ClipCardData;
}

/** Studios qui ont au moins un clip visible. Ceux qui ont le plus d'anime d'abord. */
export const getStudios = cache(async (): Promise<Studio[]> => {
    const { byTag, studios } = getAddedTags();
    const list = [...byTag].filter(([, { kind }]) => kind === 'studio');
    const ids = [...new Set(list.flatMap(([, { clips }]) => [...clips]))].sort((a, b) => b - a);
    const chunks = Array.from({ length: Math.ceil(ids.length / 100) }, (_, i) => ids.slice(i * 100, (i + 1) * 100));
    const found = new Map((await Promise.all(chunks.map(chunk => getByIds(chunk)))).flat().map(clip => [clip.id, clip]));
    const better = (a: ClipCardData, b: ClipCardData) => Number(a.explicit) - Number(b.explicit) || Number(b.isVideo) - Number(a.isVideo) || b.score - a.score;
    const all = await Promise.all(list.map(async ([tag, { clips }]): Promise<Studio[]> => {
        // Le clip d'où vient l'étiquette a pu être retiré : les autres restent.
        const clip = [...clips].flatMap(id => found.get(id) ?? []).sort(better)[0] ?? (await getClips(`${tag} order:score`, 1, 1, 21_600))[0];
        return clip ? [{ tag, anime: new Set((studios.get(tag) ?? []).map(rootOf)).size, clips: clips.size, clip }] : [];
    }));
    return all.flat().sort((a, b) => b.anime - a.anime || b.clip.score - a.clip.score);
});
