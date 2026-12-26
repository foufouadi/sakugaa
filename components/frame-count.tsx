"use client";

import { useEffect, useRef, type RefObject } from "react";
import type { ClipPlayerHandle } from "@/components/clip-player";
import type { FrameReader } from "@/lib/frame-reader";

/** Numéro de l'image affichée, pour les lecteurs sans leurs propres commandes. */
export function FrameCount({ player, film, fps = 24000 / 1001, isEmpty }: { player: RefObject<ClipPlayerHandle | null>; film?: FrameReader | undefined; fps?: number | undefined; /** Rien ne correspond de ce côté : pas de numéro à donner. */ isEmpty?: (() => boolean) | undefined }) {
    const ref = useRef<HTMLSpanElement>(null);

    useEffect(() => {
        let request = 0;
        const update = () => {
            request = requestAnimationFrame(update);
            const [text, side] = [ref.current, player.current];
            if (!text || !side || !(side.video.duration > 0)) return;
            const count = film ? film.count : Math.round(side.video.duration * fps);
            const order = film ? film.at(side.time()) : Math.min(count - 1, Math.floor(side.time() * fps));
            const label = isEmpty?.() ? 'No drawing' : `Frame ${order + 1} / ${count}`;
            if (text.textContent !== label) text.textContent = label;
        };
        request = requestAnimationFrame(update);
        return () => cancelAnimationFrame(request);
    }, [player, film, fps, isEmpty]);

    return <span ref={ref} className="ml-auto shrink-0 text-sm font-semibold tabular-nums text-foreground" />;
}
