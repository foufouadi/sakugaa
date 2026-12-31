"use client";

import { useEffect, useRef } from "react";

/** Points lus dans la vidéo : de quoi garder ses couleurs, pas ses dessins. */
const POINTS = [20, 12] as const;
/** Largeur de l'image dessinée ; l'écran l'agrandit. */
const WIDTH = 96;
/** Seize fois par seconde suffisent : chaque image se fond dans la précédente. */
const EVERY_MS = 60;
const BLEND = 0.22;
/** Part de la vidéo, au bord, qui se prolonge dehors. */
const EDGE = 0.22;

/** La lumière de la vidéo autour d'elle : ses bords se prolongent jusqu'à ceux de l'écran, en direct. À poser juste avant la vidéo. */
export function Ambient({ poster, live }: { poster: string; live: boolean }) {
    const ref = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        const canvas = ref.current;
        const scene = canvas?.parentElement;
        const context = canvas?.getContext('2d');
        const points = document.createElement('canvas');
        [points.width, points.height] = POINTS;
        const colors = points.getContext('2d');
        if (!canvas || !scene || !context || !colors) return;
        const [across, down] = POINTS;
        colors.imageSmoothingQuality = 'high';

        const paint = () => {
            const [room, screen] = [scene.getBoundingClientRect(), canvas.nextElementSibling?.getBoundingClientRect()];
            if (!screen?.width || !room.width) return;
            const scale = WIDTH / room.width;
            const height = Math.max(1, Math.round(room.height * scale));
            if (canvas.width !== WIDTH || canvas.height !== height) [canvas.width, canvas.height] = [WIDTH, height];
            context.imageSmoothingQuality = 'high';
            const [x, y, w, h] = [(screen.left - room.left) * scale, (screen.top - room.top) * scale, screen.width * scale, screen.height * scale];
            const [right, bottom] = [WIDTH - x - w, height - y - h];
            context.drawImage(points, x, y, w, h);
            // Chaque bord, retourné comme dans un miroir : la couleur continue sans coupure.
            const mirror = (left: number, top: number, sx: number, sy: number, draw: () => void) => {
                context.save();
                context.translate(left, top);
                context.scale(sx, sy);
                draw();
                context.restore();
            };
            if (x > 0.5) mirror(x, 0, -1, 1, () => context.drawImage(points, 0, 0, across * EDGE, down, 0, y, x, h));
            if (right > 0.5) mirror(x + w, 0, -1, 1, () => context.drawImage(points, across * (1 - EDGE), 0, across * EDGE, down, -right, y, right, h));
            // Puis le haut et le bas sur toute la largeur, coins compris.
            const deep = Math.max(1, h * EDGE);
            if (y > 0.5) mirror(0, y, 1, -1, () => context.drawImage(canvas, 0, y, WIDTH, deep, 0, 0, WIDTH, y));
            if (bottom > 0.5) mirror(0, y + h, 1, -1, () => context.drawImage(canvas, 0, y + h - deep, WIDTH, deep, 0, -bottom, WIDTH, bottom));
        };

        let started = false;
        const image = new Image();
        image.onload = () => {
            if (started) return;
            colors.drawImage(image, 0, 0, across, down);
            paint();
        };
        image.src = poster;

        let request = 0;
        let last = 0;
        const follow = (now: number) => {
            request = requestAnimationFrame(follow);
            // Pendant le défilement, tout le travail va au mouvement.
            if (now - last < EVERY_MS || scene.closest('[data-moving]')) return;
            last = now;
            const video = [...scene.querySelectorAll('video')].at(-1);
            if (!video || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || video.paused) return;
            colors.globalAlpha = started ? BLEND : 0.6;
            started = true;
            colors.drawImage(video, 0, 0, across, down);
            paint();
        };
        if (live && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) request = requestAnimationFrame(follow);
        const observer = new ResizeObserver(paint);
        observer.observe(scene);
        if (canvas.nextElementSibling) observer.observe(canvas.nextElementSibling);
        return () => {
            image.onload = null;
            cancelAnimationFrame(request);
            observer.disconnect();
        };
    }, [poster, live]);

    return <canvas ref={ref} width={WIDTH} height={54} aria-hidden="true" className="feed-glow absolute inset-0 h-full w-full" />;
}
