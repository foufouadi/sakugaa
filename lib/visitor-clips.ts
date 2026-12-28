/** Clips publiés des visiteurs, lus pour les pages. Leur envoi et la réponse de l'administrateur sont dans server/posts.ts. */
import { getCloudflareContext } from '@opennextjs/cloudflare';
import { cache } from 'react';
import { postingOf, PUBLISHED, type Posting } from '@/lib/posting';
import { isPostId, postImage, postVideo } from '@/lib/posts';
import { shortTitle, toTag } from '@/lib/pretty-tag';
import { getClip, PAGE_SIZE, resolveAnime, resolveArtist } from '@/lib/sakuga';
import type { Database } from '@/server/env';
import { orNone } from '@/server/kept';
import type { ClipCardData, ClipDetail } from '@/app/type/sakugabooru';

interface Row { id: number; title: string; animators: string; source: string; file: string; size: number; width: number; height: number; at: number; name: string }

/** Peut-on en proposer, et combien sont publiés ? */
export function getPosting(): Posting {
    try {
        return postingOf(getCloudflareContext().ctx);
    } catch {
        // Page préparée d'avance, hors de Cloudflare.
        return postingOf({});
    }
}

async function read(rest: string, ...values: number[]): Promise<Row[]> {
    const { DB } = getCloudflareContext().env as { DB?: Database };
    if (!DB) return [];
    const query = `SELECT p.id, p.title, p.animators, p.source, p.file, p.size, p.width, p.height, p.decided_at AS at, u.name ${PUBLISHED} ${rest}`;
    return orNone(DB.prepare(query).bind(...values).all<Row>().then(({ results }) => results));
}

/** Comme sur les autres cartes : un nom court pour les longs titres, et sans « Series ». */
function nameOf(title: string): string {
    const name = title.replace(/ series$/i, '');
    return shortTitle(toTag(name)) ?? name;
}

const toCard = ({ id, title, animators, file }: Row): ClipCardData => ({
    id, title: nameOf(title), animators, score: 0, isVideo: true, videoSrc: postVideo(file), frame: postImage(file), poster: '', explicit: false,
});

export const getPosts = async (page: number) => (await read('ORDER BY p.decided_at DESC, p.id DESC LIMIT ? OFFSET ?', PAGE_SIZE, (page - 1) * PAGE_SIZE)).map(toCard);

/** Les noms viennent du visiteur : ceux que Sakugabooru connaît mènent à leurs autres clips. */
async function findTags(title: string, animators: string): Promise<ClipDetail['tags']> {
    const [anime, ...artists] = await Promise.all([
        resolveAnime(toTag(title)).catch(() => null),
        ...animators.split(', ').filter(Boolean).map(name => resolveArtist(toTag(name)).catch(() => null)),
    ]);
    // Deux façons d'écrire un nom peuvent mener à la même page.
    const people = new Set(artists.flatMap(artist => artist?.tag ?? []));
    const tags: ClipDetail['tags'] = [...people].map(name => ({ name, type: 'artist' }));
    return anime ? [{ name: anime.tag, type: 'copyright' }, ...tags] : tags;
}

const getPost = cache(async (id: number): Promise<ClipDetail | null> => {
    const [row] = await read('AND p.id = ?', id);
    if (!row) return null;
    const { source, width, height } = row;
    return {
        ...toCard(row), source, width, height,
        tags: await findTags(row.title, row.animators),
        presumed: false,
        uploader: row.name,
        createdAt: row.at,
        ext: 'mp4',
        fileSize: row.size,
        fileUrl: postVideo(row.file),
        imageSrc: '',
        fullSrc: '',
        rating: 's',
        versions: [],
    };
});

/** Un clip de Sakugabooru, ou celui d'un visiteur. */
export const getAnyClip = (id: string) => (isPostId(id) ? getPost(Number(id)) : getClip(id));
