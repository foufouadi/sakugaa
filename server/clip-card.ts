/** Un clip tel que le navigateur l'envoie, pour le garder dans une liste. */

/** Numéro de clip ou de commentaire. */
export const parseId = (value: unknown) => {
    const id = Number(value);
    return Number.isInteger(id) && id > 0 && id < 1e9 ? id : null;
};

/** Ne garde que les champs attendus : ce que le navigateur envoie n'est jamais recopié tel quel. */
export function parseClip(value: unknown) {
    if (typeof value !== 'object' || value === null) return null;
    const clip = value as Record<string, unknown>;
    const id = parseId(clip.id);
    if (!id) return null;
    const text = (key: string, max: number) => {
        const field = clip[key];
        return typeof field === 'string' ? field.slice(0, max) : '';
    };
    const address = (key: string) => {
        const path = text(key, 500);
        return /^(\/(?![/\\])|https:\/\/(www\.)?sakugabooru\.com\/)/.test(path) ? path : '';
    };
    return {
        id,
        title: text('title', 200),
        animators: text('animators', 300),
        score: Math.trunc(Number(clip.score)) || 0,
        isVideo: clip.isVideo === true,
        videoSrc: address('videoSrc'),
        frame: address('frame'),
        poster: address('poster'),
        explicit: clip.explicit === true,
        comparable: clip.comparable === true,
    };
}
