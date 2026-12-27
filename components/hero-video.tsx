"use client";

import { useEffect, useRef } from "react";
import { shouldSaveData } from "@/components/clip-preview";
import { SilentVideo } from "@/components/silent-video";
import { loadLight } from "@/lib/light-video";

/** À partir de cette largeur à l'écran, le petit extrait serait flou. */
const LARGE_PIXELS = 640;

/**
 * Clip vedette lancé tout seul, par-dessus sa première image : son début, en plus léger, qui recommence sans fin.
 * Il démarre une fois la page chargée, se met en pause hors de l'écran, et ne se lance pas en mode
 * économie de données ou animations réduites.
 */
export function HeroVideo({ src }: { src: string }) {
    const ref = useRef<HTMLVideoElement>(null);

    useEffect(() => {
        const video = ref.current;
        if (!video || shouldSaveData()) return;
        let visible = false;
        let stop: (() => void) | undefined;
        // Lecture refusée (économie d'énergie) : la première image reste affichée.
        const play = () => { if (visible) video.play().catch(() => {}); };

        const observer = new IntersectionObserver(([entry]) => {
            visible = Boolean(entry?.isIntersecting);
            if (!visible) return video.pause();
            stop ??= loadLight(video, { src, width: video.clientWidth >= LARGE_PIXELS ? 1280 : 854, play });
            play();
        }, { threshold: 0.25 });

        const start = () => observer.observe(video);
        if (document.readyState === 'complete') start();
        else window.addEventListener('load', start, { once: true });

        return () => {
            window.removeEventListener('load', start);
            observer.disconnect();
            stop?.();
        };
    }, [src]);

    return <SilentVideo ref={ref} />;
}
