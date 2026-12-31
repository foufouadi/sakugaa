import { EXCERPT_SECONDS, excerptUrl, type ExcerptWidth } from '@/lib/excerpt';
import { coverControls } from '@/lib/iphone-controls';

interface LightVideo {
    /** Adresse du clip d'origine. */
    src: string;
    width: ExcerptWidth;
    /** Une fois l'extrait fini, continuer le clip au lieu de recommencer l'extrait. */
    whole?: boolean;
    /** Prévenu à la fin du clip, avec la vidéo qui jouait, au lieu de recommencer seul. */
    ended?: ((video: HTMLVideoElement) => void) | undefined;
    /** Lance la lecture, si elle est encore voulue. */
    play: () => void;
}

/** La suite se charge un peu avant la fin de l'extrait, pour s'enchaîner sans attendre. */
const AHEAD_SECONDS = 4;

/** Retirer l'adresse est le seul moyen fiable d'arrêter le téléchargement. */
function unload(video: HTMLVideoElement) {
    video.pause();
    video.removeAttribute('src');
    video.load();
}

/**
 * Charge une vidéo d'ambiance par son extrait léger. S'il n'existe pas encore, ou ne se lit pas,
 * c'est le clip d'origine qui joue. Renvoie de quoi tout arrêter.
 */
export function loadLight(video: HTMLVideoElement, { src, width, whole = false, ended, play }: LightVideo): () => void {
    const light = excerptUrl(src, width);
    const events = new AbortController();
    const { signal } = events;
    /** À part : sans extrait, c'est le clip d'origine qui dira la fin. */
    const ending = new AbortController();
    /** Le clip d'origine, déjà placé là où l'extrait s'arrête. */
    let rest: HTMLVideoElement | null = null;
    /** Elle aussi doit cacher les commandes de l'iPhone. */
    const cover = document.createElement('canvas');
    let uncover = () => {};

    const prepareRest = () => {
        if (rest || video.duration - video.currentTime > AHEAD_SECONDS) return;
        rest = document.createElement('video');
        Object.assign(rest, { muted: true, loop: !ended, playsInline: true, preload: 'auto', tabIndex: -1, ariaHidden: 'true', className: video.className });
        rest.style.opacity = '1';
        const next = rest;
        if (ended) rest.addEventListener('ended', () => ended(next), { signal });
        rest.src = src;
        rest.currentTime = video.duration;
    };

    video.loop = !ended;
    // Avec une suite, c'est elle qui dira la fin.
    if (ended) video.addEventListener('ended', () => { if (!rest) ended(video); }, { signal: ending.signal });
    video.src = light || src;
    if (light) video.addEventListener('error', () => { events.abort(); video.src = src; play(); }, { signal });
    if (light && whole) video.addEventListener('loadedmetadata', () => {
        // Un clip plus court que l'extrait y est déjà en entier.
        if (video.duration < EXCERPT_SECONDS - 0.5) return;
        video.loop = false;
        video.addEventListener('timeupdate', prepareRest, { signal });
        // Posée par-dessus : la dernière image de l'extrait reste dessous le temps qu'elle démarre.
        video.addEventListener('ended', () => {
            if (!rest) return;
            cover.className = video.className;
            cover.ariaHidden = 'true';
            uncover = coverControls(rest, cover);
            video.parentElement?.append(rest, cover);
            rest.play().catch(() => {});
        }, { signal });
    }, { signal });

    return () => {
        events.abort();
        ending.abort();
        unload(video);
        if (rest) unload(rest);
        rest?.remove();
        uncover();
        cover.remove();
    };
}
