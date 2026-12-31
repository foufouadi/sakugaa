/**
 * Étiquettes ajoutées aux clips par les visiteurs, une fois acceptées dans /admin. worker.ts les lit (server/clip-tags.ts)
 * et les range ici pour les pages, comme lib/removed.ts. Sakugabooru n'en sait rien : lib/sakuga.ts les ajoute à ses réponses.
 */
import { isException } from './franchises';
import { clipSeason, isSeasonTag, seasonOf } from './season';

export const TAG_GROUPS = {
    character: { label: 'Character', many: 'Characters', hint: 'Who is on screen' },
    animator: { label: 'Animator', many: 'Animators', hint: 'Who drew it' },
    studio: { label: 'Studio', many: 'Studios', hint: 'Who made the anime' },
    action: { label: 'Action', many: 'Actions', hint: 'What happens' },
    thing: { label: 'Subject', many: 'Subjects', hint: 'What we see' },
    effect: { label: 'Effect', many: 'Effects', hint: 'Fire, smoke, water…' },
    technique: { label: 'Technique', many: 'Techniques', hint: 'How it was animated' },
    format: { label: 'Type of drawing', many: 'Types of drawing', hint: 'Key animation, layout, character design…' },
    /** Proposée sans choisir : l'administrateur la range. */
    other: { label: 'Tag', many: 'Tags', hint: '' },
} as const;
export type TagGroup = keyof typeof TAG_GROUPS;
export const GROUP_IDS = Object.keys(TAG_GROUPS) as TagGroup[];
export const isGroup = (value: unknown): value is TagGroup => typeof value === 'string' && Object.hasOwn(TAG_GROUPS, value);

/** Étiquettes de Sakugabooru qu'on propose, rangées. Les plus courantes d'abord. Il ne connaît pas les studios : ceux-là évitent d'écrire le nom. */
export const KNOWN_TAGS: Partial<Record<TagGroup, string[]>> = {
    studio: ['mappa', 'ufotable', 'bones', 'toei_animation', 'studio_ghibli', 'wit_studio', 'madhouse', 'kyoto_animation', 'studio_trigger', 'studio_pierrot', 'a-1_pictures', 'cloverworks', 'production_i.g', 'sunrise', 'j.c.staff',
        'science_saru', 'gainax', 'shaft', 'tms_entertainment', 'p.a._works', 'doga_kobo', 'olm', 'studio_khara', 'comix_wave_films'],
    action: ['fighting', 'running', 'character_acting', 'walk_cycle', 'flying', 'falling', 'dancing', 'crying', 'performance', 'sports', 'henshin', 'gattai', 'henkei'],
    thing: ['creatures', 'mecha', 'animals', 'vehicle', 'food', 'crowd', 'instruments', 'missiles'],
    effect: ['smoke', 'fire', 'explosions', 'debris', 'sparks', 'lightning', 'liquid', 'wind', 'ice', 'beams', 'hair', 'fabric', 'kanada_light_flare', 'kutsuna_lightning'],
    technique: ['smears', 'impact_frames', 'background_animation', '3d_background', 'morphing', 'rotation', 'cgi', 'rotoscope', 'black_and_white', 'stop_motion', 'itano_circus', 'yutapon_cubes', 'obari_punch', 'wakame_shadows', 'kanada_dragon', 'umakoshi_eye', 'ebata_walk', 'live_action'],
    format: ['genga', 'layout', 'storyboard', 'settei', 'correction', 'character_design', 'mechanical_design', 'background_design', 'concept_art', 'illustration', 'douga', 'rough', 'title_animation', 'color_script', 'timesheet'],
};
/** Autres façons d'écrire un studio. */
export const STUDIO_NAMES: Record<string, string> = {
    'kyoani': 'kyoto_animation', 'jc staff': 'j.c.staff', 'production ig': 'production_i.g', 'pa works': 'p.a._works', 'a1 pictures': 'a-1_pictures', 'toei': 'toei_animation', 'tms': 'tms_entertainment', 'comix wave': 'comix_wave_films',
};
const groupOf = new Map(Object.entries(KNOWN_TAGS).flatMap(([group, tags]) => tags.map(tag => [tag, group as TagGroup] as const)));
export const knownGroup = (tag: string): TagGroup | undefined => groupOf.get(tag);

/** Étiquettes envoyées en une fois, et en attente pour un même compte. */
export const MAX_SENT = 10;
export const MAX_WAITING_TAGS = 50;
export const TAG_MAX = 40;

/** « Sasuke Uchiha » → sasuke_uchiha. Lettres sans accent, pour que tout le monde écrive la même ; null si ce n'en est pas une. */
export function parseTag(value: unknown): string | null {
    if (typeof value !== 'string' || value.length > TAG_MAX * 2) return null;
    const tag = value.normalize('NFKD').replace(/[\u0300-\u036f'’`]/g, '').toLowerCase().trim().replace(/[\s_]+/g, '_').replace(/^_|_$/g, '');
    // Ni « : », ni « * », ni « - » au début : ce sont des commandes de recherche.
    return tag.length >= 2 && tag.length <= TAG_MAX && /^[a-z0-9][a-z0-9_.!+&()/-]*$/.test(tag) && /[a-z]/.test(tag) ? tag : null;
}

/** « Comment le sais-tu ? » : une phrase ou un lien. */
export const NOTE_MAX = 200;
/** Fin du clip, dont le visiteur n'a pas à donner l'instant. */
export const CLIP_END = 36_000;

/** « Ghibli », « wit », « Kyoani » → le nom que le site utilise déjà, sinon celui qu'on a écrit. */
export function parseStudio(value: unknown): string | null {
    const tag = parseTag(value);
    if (!tag) return null;
    const plain = (text: string) => text.replace(/^studio_|_studio$/g, '').replace(/[^a-z0-9]/g, '');
    const other = Object.entries(STUDIO_NAMES).find(([name]) => plain(name) === plain(tag));
    return other?.[1] ?? KNOWN_TAGS.studio?.find(name => plain(name) === plain(tag)) ?? tag;
}

/**
 * Un studio fait en général toute une saison : accepté une fois, il vaut pour tous ses clips, même ceux ajoutés plus tard.
 * « series » dit alors lesquels : « shingeki_no_kyojin season:2 », ou l'anime seul. Vide : ce clip seulement.
 */
export interface StudioWork { anime: string; /** Null : tout l'anime. */ season: number | null }
export function parseWork(value: unknown): StudioWork | null {
    if (typeof value !== 'string') return null;
    const [anime, season, ...rest] = value.split(' ');
    if (!anime || rest.length || !/^[^\s~*-][^\s*]{0,99}$/.test(anime) || isSeasonTag(anime) || (season !== undefined && !isSeasonTag(season))) return null;
    return { anime, season: season ? seasonOf(season) : null };
}
/** Ce clip fait-il partie de cet anime ? Pas s'il vient d'une série que la franchise a confiée à un autre studio. */
export const isPartOf = (tags: ReadonlySet<string>, source: string) => ({ anime, season }: StudioWork) => tags.has(anime) && !isException(anime, tags) && (season === null || clipSeason(source) === season);

/** Studios d'un clip qui viennent de son anime. */
export const studioRows = ({ studios }: AddedTags, tags: string[], source: string): AddedRow[] => {
    const covers = isPartOf(new Set(tags), source);
    return [...studios].flatMap(([tag, works]) => {
        const work = works.find(covers);
        return work ? [{ clip: work.clip, tag, kind: 'studio', at: 0, series: '' } satisfies AddedRow] : [];
    });
};
export const studiosOf = (added: AddedTags, tags: string[], source: string): string[] => studioRows(added, tags, source).map(({ tag }) => tag);

/** Passage d'un clip, en secondes ; null s'il n'a pas de sens. */
export function parsePart(start: unknown, stop: unknown): { start: number; stop: number } | null {
    const valid = (value: unknown): value is number => typeof value === 'number' && value >= 0 && value <= CLIP_END;
    if (!valid(start) || !valid(stop) || stop <= start) return null;
    return { start: Math.round(start * 1000) / 1000, stop: Math.round(stop * 1000) / 1000 };
}

/** 6,24 → « 0:06.2 » */
export const clock = (time: number) => {
    const tenths = Math.floor(time * 10 + 1e-6);
    return `${Math.floor(tenths / 600)}:${String(Math.floor(tenths / 10) % 60).padStart(2, '0')}.${tenths % 10}`;
};

/** Ligne de la base : une étiquette, ou un passage (« start » et « stop » remplis, l'animateur dans « tag »). */
export interface AddedLine { clip: number; tag: string; kind: TagGroup; at: number; series: string; start: number | null; stop: number | null }
export interface AddedPart { artist: string; from: number; to: number; at: number }
export interface AddedRow { clip: number; tag: string; kind: TagGroup; at: number; series: string }
/** « series » : les anime de ces clips. */
interface TagClips { kind: TagGroup; clips: ReadonlySet<number>; series: ReadonlySet<string>; version: string }
export interface AddedTags {
    byTag: ReadonlyMap<string, TagClips>;
    byClip: ReadonlyMap<number, readonly AddedRow[]>;
    /** Passages de chaque clip. */
    parts: ReadonlyMap<number, readonly AddedPart[]>;
    /** Anime et saisons de chaque studio, et le clip où il a été ajouté. */
    studios: ReadonlyMap<string, readonly (StudioWork & { clip: number })[]>;
    /** Change dès qu'un studio est ajouté ou retiré. */
    studioVersion: string;
}

const versionOf = (rows: readonly { at: number }[]) => `${rows.length}.${Math.max(...rows.map(row => row.at))}`;

export function toAddedTags(lines: AddedLine[]): AddedTags {
    const rows = lines.filter(line => line.start === null);
    const studios = rows.filter(row => row.kind === 'studio');
    const parts = lines.flatMap(({ clip, tag, at, start, stop }) => (start === null || stop === null ? [] : [{ clip, artist: tag, from: start, to: stop, at }]));
    return {
        byTag: new Map([...Map.groupBy(rows, row => row.tag)].map(([tag, list]) => [tag, { kind: list[0]!.kind, clips: new Set(list.map(row => row.clip)), series: new Set(list.flatMap(row => row.series.split(' ').filter(name => name && !isSeasonTag(name)))), version: versionOf(list) }])),
        byClip: Map.groupBy(rows, row => row.clip),
        parts: Map.groupBy(parts, part => part.clip),
        studios: new Map([...Map.groupBy(studios, row => row.tag)].map(([tag, list]) => [tag, [...new Map(list.map(row => [row.series, row.clip]))].flatMap(([series, clip]) => { const work = parseWork(series); return work ? [{ ...work, clip }] : []; })])),
        studioVersion: studios.length ? versionOf(studios) : '',
    };
}

/** Change avec les étiquettes que cette page montre : elle seule est refaite, pas tout le site. */
export function addedVersion({ byTag, byClip, parts: timed, studioVersion }: AddedTags, url: URL): string {
    if (!byTag.size && !timed.size) return '';
    const clip = Number(/^\/clips\/(\d+)$/.exec(url.pathname)?.[1]);
    const rows = byClip.get(clip);
    const passages = timed.get(clip);
    const asked = `${url.searchParams.get('search') ?? ''} ${url.searchParams.get('tags') ?? ''}`.split(/[\s,]+/);
    const parts = [rows && versionOf(rows), passages && `p${versionOf(passages)}`, /^\/studios(\/|$)/.test(url.pathname) && `s${studioVersion}`, ...asked.map(tag => byTag.get(tag.replace(/^-/, ''))?.version)].filter(Boolean);
    return parts.length ? `-t${parts.join('-')}` : '';
}

const NONE = toAddedTags([]);
const shared = globalThis as { sakugaaTags?: WeakMap<object, AddedTags> };
const requests = () => shared.sakugaaTags ??= new WeakMap();
export const keepAddedTags = (context: object, tags: AddedTags) => { requests().set(context, tags); };
export const addedTagsOf = (context: object): AddedTags => requests().get(context) ?? NONE;

/** Pour les barres de recherche : nom, genre, nombre de clips, et anime pour un personnage. Les plus utilisées d'abord. */
export type AddedList = [tag: string, kind: TagGroup, count: number, series: string[]][];
export const toAddedList = ({ byTag }: AddedTags): AddedList => [...byTag].map(([tag, { kind, clips, series }]): AddedList[number] => [tag, kind, clips.size, kind === 'character' ? [...series] : []]).sort((a, b) => b[2] - a[2]);

/** Les mêmes, par genre. Celles que Sakugabooru connaît déjà sont dans KNOWN_TAGS. */
export function loadedGroups(added: AddedList): Record<TagGroup, string[]> {
    const groups = Object.fromEntries(GROUP_IDS.map(id => [id, [] as string[]])) as Record<TagGroup, string[]>;
    for (const [name, kind] of added) if (!groupOf.has(name)) groups[kind].push(name);
    return groups;
}
