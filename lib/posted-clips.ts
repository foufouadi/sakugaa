/** Clips publiés des visiteurs, tels que les listes les mélangent à ceux de Sakugabooru (voir lib/sakuga.ts). */
import { getCloudflareContext } from '@opennextjs/cloudflare';
import { cache } from 'react';
import { postingOf, PUBLISHED, type Posting } from '@/lib/posting';
import { postImage, postVideo } from '@/lib/posts';
import { shortTitle, toTag } from '@/lib/pretty-tag';
import type { Database } from '@/server/env';
import { orNone } from '@/server/kept';
import type { ClipCardData } from '@/app/type/sakugabooru';

export interface PostedRow { id: number; title: string; animators: string; source: string; file: string; size: number; width: number; height: number; at: number; name: string; likes: number; note: string; parent: number | null }

/** Clips lus au plus pour les listes, les plus récents d'abord. */
const MAX_LISTED = 2_000;

/** Peut-on en proposer, et combien sont publiés ? */
export function getPosting(): Posting {
    try {
        return postingOf(getCloudflareContext().ctx);
    } catch {
        // Page préparée d'avance, hors de Cloudflare.
        return postingOf({});
    }
}

export async function readPosted(rest: string, ...values: number[]): Promise<PostedRow[]> {
    const { DB } = getCloudflareContext().env as { DB?: Database };
    if (!DB) return [];
    const query = (likes: string, more: string) => `SELECT p.id, p.title, p.animators, p.source, p.file, p.size, p.width, p.height, p.decided_at AS at, u.name, ${likes} AS likes, ${more} ${PUBLISHED} ${rest}`;
    const run = (likes: string, more: string) => DB.prepare(query(likes, more)).bind(...values).all<PostedRow>().then(({ results }) => results);
    // Les likes, les détails et le clip lié sont venus plus tard : une base qui ne les a pas encore donne quand même ses clips.
    return orNone(run('(SELECT COUNT(*) FROM clip_likes l WHERE l.clip_id = p.id)', 'p.note, p.parent').catch((error: unknown) => {
        if (/no such (table: clip_likes|column: p\.)/i.test(String(error))) return rest.includes('p.parent') ? [] : run('0', "'' AS note, NULL AS parent");
        throw error;
    }));
}

/** Comme sur les autres cartes : un nom court pour les longs titres, et sans « Series ». */
function nameOf(title: string): string {
    const name = title.replace(/ series$/i, '');
    return shortTitle(toTag(name)) ?? name;
}

export const postedCard = ({ id, title, animators, file, likes }: PostedRow): ClipCardData => ({
    id, title: nameOf(title), animators, score: likes, isVideo: true, videoSrc: postVideo(file), frame: postImage(file), poster: '', explicit: false,
});

export interface PostedClip { id: number; at: number; tags: string[]; card: ClipCardData; row: PostedRow }

/** Ses étiquettes viennent des noms écrits par le visiteur. Comme sur Sakugabooru, un anime est aussi rangé dans sa franchise (« _series »). */
function tagsOf({ title, animators }: PostedRow): string[] {
    const anime = toTag(title);
    return ['animated', anime, ...(anime.endsWith('_series') ? [] : [`${anime}_series`]), ...animators.split(',').map(toTag).filter(Boolean)];
}

const getAll = cache(async (): Promise<PostedClip[]> => {
    if (!getPosting().count) return [];
    const rows = await readPosted('ORDER BY p.decided_at DESC, p.id DESC LIMIT ?', MAX_LISTED);
    return rows.map(row => ({ id: row.id, at: row.at, tags: tagsOf(row), card: postedCard(row), row }));
});

/** Un filtre que seul Sakugabooru sait lire : null, le clip d'un visiteur n'y répond pas. */
function filterOf(tag: string): ((clip: PostedClip) => boolean) | null {
    if (tag === 'rating:s' || tag === 'order:score' || tag === 'order:id_desc') return () => true;
    const since = /^date:>=(\d{4}-\d\d-\d\d)$/.exec(tag)?.[1];
    if (since) return clip => clip.at * 1000 >= Date.parse(since);
    if (/^-?[a-z]+:/.test(tag) && FILTERS.test(tag)) return null;
    return tag.startsWith('-') ? clip => !clip.tags.includes(tag.slice(1)) : clip => clip.tags.includes(tag);
}
/** « re:_zero… » est un anime, pas un filtre. */
const FILTERS = /^-?(order|date|rating|score|source|id|md5|user|vote|fav|parent|pool|season|sort|width|height|mpixels|filesize|ext|filetype|status|limit|sub|holds|deleted):/;

/** Ceux qui répondent à une recherche. */
export async function findPosted(search: string): Promise<PostedClip[]> {
    const filters = search.split(' ').filter(Boolean).map(filterOf);
    if (filters.includes(null)) return [];
    return (await getAll()).filter(clip => filters.every(accepts => accepts!(clip)));
}
