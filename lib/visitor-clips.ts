/** Clips publiés des visiteurs, lus pour les pages. Leur envoi et la réponse de l'administrateur sont dans server/posts.ts. */
import { cache } from 'react';
import { getPosting, postedCard, readPosted } from '@/lib/posted-clips';
import { isPostId, postVideo } from '@/lib/posts';
import { toTag } from '@/lib/pretty-tag';
import { getClip, resolveAnime, resolveArtist } from '@/lib/sakuga';
import type { ClipCardData, ClipDetail } from '@/app/type/sakugabooru';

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
    const [row] = await readPosted('AND p.id = ?', id);
    if (!row) return null;
    const { source, width, height } = row;
    return {
        ...postedCard(row), note: row.note, parent: row.parent, source, width, height,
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

/** Clips postés reliés à un même clip, montrés au plus. */
const MAX_LINKED = 12;

const toCard = ({ id, title, animators, score, isVideo, videoSrc, frame, poster, explicit }: ClipDetail): ClipCardData =>
    ({ id, title, animators, score, isVideo, videoSrc, frame, poster, explicit });

/** Le clip auquel celui-ci a été relié par son auteur, puis ceux que les visiteurs lui ont reliés. */
export async function getLinked({ id, parent }: ClipDetail): Promise<ClipCardData[]> {
    if (!getPosting().count) return [];
    const [above, below] = await Promise.all([
        parent ? getAnyClip(String(parent)).catch(() => null) : null,
        readPosted('AND p.parent = ? ORDER BY p.decided_at DESC, p.id DESC LIMIT ?', id, MAX_LINKED),
    ]);
    return [...(above ? [toCard(above)] : []), ...below.filter(row => row.id !== above?.id).map(postedCard)];
}
