"use client";

import { useEffect, useRef, type RefObject } from "react";
import type { ClipPlayerHandle } from "@/components/clip-player";

/** Pour rester sur la dernière image, sans la dépasser. */
const LAST_FRAME = 0.02;

interface SharedTimelineProps {
    player: RefObject<ClipPlayerHandle | null>;
    /** Passage que la barre parcourt ; null tant que les vidéos ne sont pas prêtes. */
    range: () => { from: number; to: number } | null;
    onMove: (time: number) => void;
}

/** Barre de temps des deux vidéos à la fois, d'après celle de gauche. */
export function SharedTimeline({ player, range, onMove }: SharedTimelineProps) {
    const ref = useRef<HTMLInputElement>(null);

    useEffect(() => {
        let request = 0;
        const update = () => {
            request = requestAnimationFrame(update);
            const [side, slider, passage] = [player.current, ref.current, range()];
            if (!side || !slider || !passage) return;
            const { from } = passage;
            const to = Math.max(from, passage.to - LAST_FRAME);
            const time = side.time();
            slider.min = String(from);
            slider.max = String(to);
            slider.value = String(time);
            slider.style.setProperty('--played', `${to > from ? Math.min(100, Math.max(0, ((time - from) / (to - from)) * 100)) : 0}%`);
        };
        request = requestAnimationFrame(update);
        return () => cancelAnimationFrame(request);
    }, [player, range]);

    return (
        <input ref={ref} type="range" min={0} max={1} step="any" defaultValue={0} aria-label="Position in both videos" className="frame-slider"
            onInput={event => onMove(Number(event.currentTarget.value))} />
    );
}
