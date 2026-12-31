"use client";

/**
 * L'image à l'écran, en pleine qualité. La vidéo affichée vient d'un autre site : le navigateur
 * interdit de la recopier. On en télécharge donc le fichier par le nôtre, une seule fois par clip.
 */
import { downloadHref, recordDownload, saveBlob, secondsToWait } from "@/lib/downloads";

/** Attente d'une étape de la vidéo ; au-delà, elle ne viendra plus. */
const WAIT_MS = 15_000;
/** Un fichier plus lourd remplirait la mémoire d'un téléphone. */
const MAX_BYTES = 80 * 1024 * 1024;

export type SaveProblem = 'busy' | 'heavy' | 'failed';
export class SaveError extends Error {
    constructor(readonly problem: SaveProblem) { super(problem); }
}

let opened: { src: string; video: Promise<HTMLVideoElement>; url?: string } | null = null;

const once = (video: HTMLVideoElement, event: string) => new Promise<void>((resolve, reject) => {
    const end = (done: () => void) => () => {
        clearTimeout(timer);
        video.removeEventListener(event, good);
        video.removeEventListener('error', bad);
        done();
    };
    const good = end(resolve);
    const bad = end(() => reject(new SaveError('failed')));
    const timer = setTimeout(bad, WAIT_MS);
    video.addEventListener(event, good);
    video.addEventListener('error', bad);
});

async function download(src: string, clipId: number): Promise<Blob> {
    // Clip d'un visiteur : le fichier est déjà sur le site.
    const own = src.startsWith('/');
    if (!own && secondsToWait() > 0) throw new SaveError('busy');
    const response = await fetch(own ? src : downloadHref(src, clipId));
    if (response.status === 429) throw new SaveError('busy');
    if (!response.ok) throw new SaveError('failed');
    if (!own) recordDownload();
    if (Number(response.headers.get('X-File-Size') ?? response.headers.get('Content-Length')) > MAX_BYTES) {
        await response.body?.cancel();
        throw new SaveError('heavy');
    }
    return response.blob();
}

/** Oublie le fichier : la page du clip est quittée. */
export function closeFrames() {
    if (opened?.url) URL.revokeObjectURL(opened.url);
    opened = null;
}

function open(src: string, clipId: number): Promise<HTMLVideoElement> {
    if (opened?.src === src) return opened.video;
    closeFrames();
    const current: NonNullable<typeof opened> = {
        src,
        video: download(src, clipId).then(async blob => {
            const video = document.createElement('video');
            video.muted = true;
            video.playsInline = true;
            video.preload = 'auto';
            const url = URL.createObjectURL(blob);
            if (opened === current) current.url = url;
            else {
                URL.revokeObjectURL(url);
                throw new SaveError('failed');
            }
            const ready = once(video, 'loadeddata');
            video.src = url;
            await ready;
            // Safari ne donne aucune image d'une vidéo jamais lancée.
            await video.play().then(() => video.pause(), () => undefined);
            return video;
        }),
    };
    opened = current;
    // Un échec n'est pas gardé : le prochain essai recommence.
    current.video.catch(() => { if (opened === current) closeFrames(); });
    return current.video;
}

/** « time » : milieu de l'image voulue, en secondes. */
export async function saveFrame({ src, clipId, time, frame }: { src: string; clipId: number; time: number; frame: number }) {
    const video = await open(src, clipId);
    // L'image demandée est vraiment prête à être copiée, pas seulement atteinte.
    const drawn = 'requestVideoFrameCallback' in video ? new Promise<void>(resolve => {
        video.requestVideoFrameCallback(() => resolve());
        setTimeout(resolve, 700);
    }) : null;
    const reached = once(video, 'seeked');
    video.currentTime = time;
    await reached;
    await drawn;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d', { alpha: false })?.drawImage(video, 0, 0);
    const image = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!image) throw new SaveError('failed');

    const name = `sakuga-${clipId}-frame-${frame}.png`;
    const file = new File([image], name, { type: 'image/png' });
    // Sur téléphone, la feuille de partage permet de la mettre dans les photos.
    if (window.matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
        try {
            return await navigator.share({ files: [file] });
        } catch (error) {
            if ((error as Error).name === 'AbortError') return;
        }
    }
    saveBlob(image, name);
}
