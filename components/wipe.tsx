"use client";

import { useCallback, useRef, type RefObject } from "react";

const WIPE_MS = 700;
/** Au-delà, la suite apparaît même si elle n'a pas fini de charger. */
const WAIT_MS = 1200;
const EASING = 'cubic-bezier(0.65, 0, 0.2, 1)';

export const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Se résout quand il y a quelque chose à voir, ou après « limit ». */
export function whenReady(media: Element | null | undefined, limit = WAIT_MS): Promise<unknown> {
    const loaded = media instanceof HTMLVideoElement && media.readyState < HTMLMediaElement.HAVE_CURRENT_DATA
        ? new Promise(resolve => media.addEventListener('loadeddata', resolve, { once: true }))
        : media instanceof HTMLImageElement ? media.decode().catch(() => {}) : Promise.resolve();
    return Promise.race([loaded, new Promise(resolve => setTimeout(resolve, limit))]);
}

type Media = HTMLVideoElement | HTMLImageElement | HTMLCanvasElement;
const mediaIn = (box: HTMLElement | null) => box?.querySelector<Media>('video, img, canvas:not([data-wipe])');

function sizeOf(media: Media): [number, number] {
    if (media instanceof HTMLVideoElement) return media.readyState < HTMLMediaElement.HAVE_CURRENT_DATA ? [0, 0] : [media.videoWidth, media.videoHeight];
    return media instanceof HTMLImageElement ? [media.naturalWidth, media.naturalHeight] : [media.width, media.height];
}

export interface Wipe {
    boxRef: RefObject<HTMLDivElement | null>;
    copyRef: RefObject<HTMLCanvasElement | null>;
    edgeRef: RefObject<HTMLDivElement | null>;
    /** Garde une copie de ce qui est à l'écran. « way » : 1 pour découvrir de gauche à droite, -1 dans l'autre sens. « whole » : la copie couvre toute la boîte. */
    copy: (way: 1 | -1, whole?: boolean) => void;
    /** La suite est là, sous la copie : la découvre quand elle est prête. Renvoie de quoi tout arrêter. */
    reveal: (onReady?: () => void) => () => void;
}

/** Une ligne blanche traverse l'image et découvre la suivante : la même partout où une étape en remplace une autre. */
export function useWipe(): Wipe {
    const boxRef = useRef<HTMLDivElement>(null);
    const copyRef = useRef<HTMLCanvasElement>(null);
    const edgeRef = useRef<HTMLDivElement>(null);
    const heading = useRef(0);

    const copy = useCallback((way: 1 | -1, whole = false) => {
        const media = mediaIn(boxRef.current);
        const canvas = copyRef.current;
        const context = canvas?.getContext('2d');
        heading.current = 0;
        if (!media || !canvas || !context || calm()) return;
        const [w, h] = sizeOf(media);
        if (!w || !h) return;
        const ratio = Math.min(2, window.devicePixelRatio);
        const height = whole ? boxRef.current!.offsetHeight : media.clientHeight;
        const area = media.clientHeight * ratio;
        canvas.width = media.clientWidth * ratio;
        canvas.height = height * ratio;
        canvas.style.height = `${height}px`;
        const scale = Math.min(canvas.width / w, area / h);
        context.fillStyle = '#131317';
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.fillStyle = '#000';
        context.fillRect(0, 0, canvas.width, area);
        context.drawImage(media, (canvas.width - w * scale) / 2, (area - h * scale) / 2, w * scale, h * scale);
        heading.current = way;
    }, []);

    const reveal = useCallback((onReady?: () => void) => {
        const canvas = copyRef.current;
        const edge = edgeRef.current;
        const way = heading.current;
        heading.current = 0;
        if (!canvas || !edge) return () => {};
        canvas.style.visibility = way ? 'visible' : 'hidden';
        edge.style.height = canvas.style.height;
        let animations: Animation[] = [];
        let wanted = true;
        if (way || onReady) void whenReady(mediaIn(boxRef.current)).then(() => {
            if (!wanted) return;
            onReady?.();
            if (!way) return;
            const timing = { duration: WIPE_MS, easing: EASING, fill: 'forwards' } as const;
            animations = [
                canvas.animate({ clipPath: ['inset(0)', way > 0 ? 'inset(0 0 0 100%)' : 'inset(0 100% 0 0)'] }, timing),
                edge.animate({ transform: way > 0 ? ['translateX(0)', 'translateX(100%)'] : ['translateX(100%)', 'translateX(0)'], opacity: [1, 1, 0], offset: [0, 0.9, 1] }, timing),
            ];
            animations[0]!.onfinish = () => { canvas.style.visibility = 'hidden'; };
        });
        return () => {
            wanted = false;
            for (const animation of animations) animation.cancel();
        };
    }, []);

    return { boxRef, copyRef, edgeRef, copy, reveal };
}

/** À la fin de la boîte, au-dessus de tout le reste. */
export function WipeLayers({ copyRef, edgeRef }: Pick<Wipe, 'copyRef' | 'edgeRef'>) {
    return (
        <>
            <canvas ref={copyRef} data-wipe aria-hidden="true" className="pointer-events-none invisible absolute inset-x-0 top-0 w-full" />
            <div ref={edgeRef} aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 opacity-0">
                <span className="wipe-edge" />
            </div>
        </>
    );
}

const OPENING_MS = 1300;

/**
 * Ouverture de la comparaison : une seule image, que la ligne traverse jusqu'au milieu. Une moitié est finie, l'autre dessinée ;
 * puis chacune rejoint son côté en se complétant.
 */
export function playOpening(left: Wipe, right: Wipe): () => void {
    const [a, b, edge] = [left.boxRef.current, right.boxRef.current, left.edgeRef.current];
    if (!a || !b || !edge || calm()) return () => {};
    const [from, to] = [a.getBoundingClientRect(), b.getBoundingClientRect()];
    const x = (to.left + to.right - from.left - from.right) / 4;
    const y = (to.top + to.bottom - from.top - from.bottom) / 4;
    const [atLeft, atRight] = [`translate(${x}px, ${y}px)`, `translate(${-x}px, ${-y}px)`];
    const easing = EASING;
    const apart = 'cubic-bezier(0.3, 1, 0.35, 1)';
    const timing = { duration: OPENING_MS, fill: 'backwards' } as const;
    edge.style.height = `${from.height}px`;
    const titles = [a, b].map(box => box.previousElementSibling).filter(title => title !== null);
    const animations = [
        a.animate([{ transform: atLeft }, { transform: atLeft, offset: 0.58, easing: apart }, { transform: 'none' }], timing),
        b.animate([
            { transform: atRight, clipPath: 'inset(0 0 0 100%)', easing },
            { transform: atRight, clipPath: 'inset(0 0 0 50%)', offset: 0.5 },
            { transform: atRight, clipPath: 'inset(0 0 0 50%)', offset: 0.58, easing: apart },
            { transform: 'none', clipPath: 'inset(0)' },
        ], timing),
        edge.animate([
            { transform: 'translateX(100%)', opacity: 1, easing },
            { transform: 'translateX(50%)', opacity: 1, offset: 0.5 },
            { transform: 'translateX(50%)', opacity: 1, offset: 0.58 },
            { transform: 'translateX(50%)', opacity: 0, offset: 0.72 },
            { transform: 'translateX(50%)', opacity: 0 },
        ], timing),
        ...titles.map(title => title.animate([{ opacity: 0 }, { opacity: 0, offset: 0.65 }, { opacity: 1 }], timing)),
    ];
    for (const animation of animations) animation.pause();
    let wanted = true;
    void Promise.all([a, b].map(box => whenReady(mediaIn(box), 600))).then(() => { if (wanted) for (const animation of animations) animation.play(); });
    return () => {
        wanted = false;
        for (const animation of animations) animation.cancel();
    };
}
