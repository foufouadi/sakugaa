/** Clips publiés des visiteurs, lus pour les pages. Leur envoi et la réponse de l'administrateur sont dans server/posts.ts. */
import { cache } from 'react';
import { postedCard, readPosted } from '@/lib/posted-clips';
import { isPostId, postVideo } from '@/lib/posts';
import { toTag } from '@/lib/pretty-tag';
import { getClip, resolveAnime, resolveArtist } from '@/lib/sakuga';
import type { ClipDetail } from '@/app/type/sakugabooru';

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
        ...postedCard(row), source, width, height,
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
