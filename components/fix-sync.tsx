"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, type RefObject } from "react";
import { iconButton, type ClipPlayerHandle } from "@/components/clip-player";
import { HoldButton } from "@/components/hold-button";

interface FixSyncProps {
    /** Le seul côté qui bouge ; l'autre reste sur l'image à retrouver. */
    player: RefObject<ClipPlayerHandle | null>;
    message: string;
    onMove: () => void;
    onMatch: () => void;
    onCancel: () => void;
}

const LAST_FRAME = 0.02;
const button = "btn-smooth h-11 flex-1 rounded-full text-sm font-semibold touch-manipulation";

/** Corriger le calage : une seule chose à déplacer, une seule réponse à donner. */
export function FixSync({ player, message, onMove, onMatch, onCancel }: FixSyncProps) {
    const ref = useRef<HTMLInputElement>(null);

    useEffect(() => {
        let request = 0;
        const update = () => {
            request = requestAnimationFrame(update);
            const [slider, side] = [ref.current, player.current];
            if (!slider || !side || !(side.video.duration > 0)) return;
            const [time, end] = [side.time(), side.video.duration];
            slider.max = String(end);
            slider.value = String(time);
            slider.style.setProperty('--played', `${time / end * 100}%`);
        };
        request = requestAnimationFrame(update);
        return () => cancelAnimationFrame(request);
    }, [player]);

    const step = (direction: 1 | -1, repeated = false) => {
        const side = player.current;
        if (!side?.canStep(direction) || (repeated && side.video.seeking)) return;
        onMove();
        side.step(direction);
    };
    const stepRef = useRef(step);
    useEffect(() => { stepRef.current = step; });

    // Au clavier, les flèches ne déplacent que les dessins.
    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if (event.ctrlKey || event.metaKey || event.altKey) return;
            const forward = event.key === 'ArrowRight' || event.key === '.';
            const backward = event.key === 'ArrowLeft' || event.key === ',';
            const space = event.key === ' ' && !(event.target as HTMLElement).closest('button, a');
            if (!forward && !backward && !space) return;
            event.preventDefault();
            event.stopImmediatePropagation();
            if (!space) stepRef.current(forward ? 1 : -1, event.repeat);
        };
        window.addEventListener('keydown', onKey, { capture: true });
        return () => window.removeEventListener('keydown', onKey, { capture: true });
    }, []);

    return (
        <div role="group" aria-label="Fix the sync" className="w-full max-w-md p-4 rounded-3xl bg-surface-muted border border-white/15 shadow-[0_8px_30px_rgba(0,0,0,0.6)]">
            <p role="status" className="text-center text-sm font-semibold text-foreground">{message}</p>
            <div className="mt-2 flex items-center gap-1">
                <HoldButton className={iconButton} onStep={repeated => step(-1, repeated)} aria-label="Previous drawing" title="Previous drawing (←)">
                    <ChevronLeft size={24} aria-hidden="true" />
                </HoldButton>
                <input
                    ref={ref}
                    type="range"
                    min={0}
                    max={1}
                    step="any"
                    defaultValue={0}
                    aria-label="Position in the drawings"
                    className="frame-slider"
                    onInput={event => {
                        const side = player.current;
                        onMove();
                        if (side) side.seek(Math.min(side.video.duration - LAST_FRAME, Number(event.currentTarget.value)));
                    }}
                />
                <HoldButton className={iconButton} onStep={repeated => step(1, repeated)} aria-label="Next drawing" title="Next drawing (→)">
                    <ChevronRight size={24} aria-hidden="true" />
                </HoldButton>
            </div>
            <div className="mt-3 flex gap-2">
                <button type="button" onClick={onCancel} className={`${button} border border-white/15 text-foreground hover:border-white/35`}>Cancel</button>
                <button type="button" onClick={onMatch} className={`${button} bg-foreground text-background hover:bg-white`}>This one matches</button>
            </div>
        </div>
    );
}
