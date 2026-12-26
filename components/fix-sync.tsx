"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, type RefObject } from "react";
import { iconButton, type ClipPlayerHandle } from "@/components/clip-player";
import { HoldButton } from "@/components/hold-button";

interface Side { label: string; player: RefObject<ClipPlayerHandle | null> }

interface FixSyncProps {
    /** Les deux côtés ; un seul bouge à la fois. */
    sides: { left: Side; right: Side };
    moving: 'left' | 'right';
    onChoose: (side: 'left' | 'right') => void;
    /** Recherche du plan en cours. */
    busy: boolean;
    onNone: () => void;
    message: string;
    onMove: () => void;
    onMatch: () => void;
    onCancel: () => void;
}

const LAST_FRAME = 0.02;
const button = "btn-smooth h-11 flex-1 px-2 rounded-full text-sm whitespace-nowrap disabled:opacity-50 font-semibold touch-manipulation";

/** Corriger le calage : on déplace un côté jusqu'à ce que les deux images aillent ensemble, ou on dit qu'il n'y a pas de dessin. */
export function FixSync({ sides, moving, onChoose, busy, onNone, message, onMove, onMatch, onCancel }: FixSyncProps) {
    const { player } = sides[moving];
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

    // Au clavier, les flèches ne déplacent que le côté choisi.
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
            <div role="group" aria-label="Side to move" className="mt-3 flex p-1 rounded-full bg-black/30">
                {(['left', 'right'] as const).map(side => (
                    <button key={side} type="button" aria-pressed={side === moving} onClick={() => onChoose(side)} className={`flex-1 h-9 rounded-full text-sm font-semibold touch-manipulation transition-colors duration-200 ${side === moving ? 'bg-white/15 text-foreground' : 'text-muted-foreground hover:text-foreground'}`}>
                        {sides[side].label}
                    </button>
                ))}
            </div>
            <div className="mt-2 flex items-center gap-1">
                <HoldButton className={iconButton} onStep={repeated => step(-1, repeated)} aria-label="Previous image" title="Previous image (←)">
                    <ChevronLeft size={24} aria-hidden="true" />
                </HoldButton>
                <input
                    ref={ref}
                    type="range"
                    min={0}
                    max={1}
                    step="any"
                    defaultValue={0}
                    aria-label={`Position in: ${sides[moving].label}`}
                    className="frame-slider"
                    onInput={event => {
                        const side = player.current;
                        onMove();
                        if (side) side.seek(Math.min(side.video.duration - LAST_FRAME, Number(event.currentTarget.value)));
                    }}
                />
                <HoldButton className={iconButton} onStep={repeated => step(1, repeated)} aria-label="Next image" title="Next image (→)">
                    <ChevronRight size={24} aria-hidden="true" />
                </HoldButton>
            </div>
            <div className="mt-3 flex gap-2">
                <button type="button" onClick={onCancel} disabled={busy} className={`${button} border border-white/15 text-foreground hover:border-white/35`}>Cancel</button>
                <button type="button" onClick={onNone} disabled={busy} title="There is no drawing for this shot" className={`${button} border border-white/15 text-foreground hover:border-white/35`}>{busy ? 'Looking…' : 'No drawing'}</button>
                <button type="button" onClick={onMatch} disabled={busy} className={`${button} bg-foreground text-background hover:bg-white`}>They match</button>
            </div>
        </div>
    );
}
