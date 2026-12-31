import type { ClipCardData } from '@/app/type/sakugabooru';

/** Le clip touché sur l'accueil : For you s'ouvre dessus. À part du fil, pour ne pas le charger avec l'accueil. */
let first: ClipCardData | null = null;

export function startFeedWith(clip: ClipCardData) {
    first = clip;
}

export function takeFirst(): ClipCardData | null {
    const clip = first;
    first = null;
    return clip;
}
