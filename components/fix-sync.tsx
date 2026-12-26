"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import { iconButton, type ClipPlayerHandle } from "@/components/clip-player";
import { HoldButton } from "@/components/hold-button";

/** Ce que l'on a déplacé en dernier : les flèches du clavier continuent avec. */
export type Moving = 'both' | 'left' | 'right';

const LAST_FRAME = 0.02;
const button = "btn-smooth h-11 px-4 sm:px-5 rounded-full text-sm font-semibold whitespace-nowrap touch-manipulation disabled:opacity-50";
const plain = `${button} border border-white/15 text-foreground hover:border-white/35`;
const main = `${button} bg-foreground text-background hover:bg-white`;

function moveOne(player: RefObject<ClipPlayerHandle | null>, direction: 1 | -1, repeated: boolean, onMove: () => void) {
    const side = player.current;
    if (!side?.canStep(direction) || (repeated && side.video.seeking)) return;
    onMove();
    side.step(direction);
}

function Row({ name, onStep, children }: { name: string; onStep: (direction: 1 | -1, repeated: boolean) => void; children: ReactNode }) {
    return (
        <div role="group" aria-label={`Move: ${name}`} className="flex items-center gap-1">
            <HoldButton className={iconButton} onStep={repeated => onStep(-1, repeated)} aria-label={`Previous frame: ${name}`} title="Previous frame">
                <ChevronLeft size={24} aria-hidden="true" />
            </HoldButton>
            {children}
            <HoldButton className={iconButton} onStep={repeated => onStep(1, repeated)} aria-label={`Next frame: ${name}`} title="Next frame">
                <ChevronRight size={24} aria-hidden="true" />
            </HoldButton>
        </div>
    );
}

interface SideBarProps { name: string; player: RefObject<ClipPlayerHandle | null>; onMove: () => void }

/** Barre d'un seul côté, juste sous sa vidéo : elle le déplace sans l'autre. */
export function SideBar({ name, player, onMove }: SideBarProps) {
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

    return (
        <Row name={name} onStep={(direction, repeated) => moveOne(player, direction, repeated, onMove)}>
            <input
                ref={ref}
                type="range"
                min={0}
                max={1}
                step="any"
                defaultValue={0}
                aria-label={`Position: ${name}`}
                className="frame-slider"
                onInput={event => {
                    const side = player.current;
                    onMove();
                    if (side) side.seek(Math.min(side.video.duration - LAST_FRAME, Number(event.currentTarget.value)));
                }}
            />
        </Row>
    );
}

interface FixSyncProps {
    sides: { left: RefObject<ClipPlayerHandle | null>; right: RefObject<ClipPlayerHandle | null> };
    moving: Moving;
    onMove: (moving: Moving) => void;
    /** Barre et pas à pas des deux côtés à la fois. */
    bothBar: ReactNode;
    onStepBoth: (direction: 1 | -1, repeated: boolean) => void;
    /** Un côté a été déplacé sans l'autre. */
    changed: boolean;
    /** Au moins une correction gardée depuis l'ouverture. */
    saved: boolean;
    busy: boolean;
    message: string;
    onFrame: () => void;
    onAround: () => void;
    onNone: () => void;
    onDone: () => void;
    onCancel: () => void;
}

/** Corriger le calage : on avance les deux jusqu'à l'image décalée, puis on déplace un côté avec sa barre. */
export function FixSync({ sides, moving, onMove, bothBar, onStepBoth, changed, saved, busy, message, onFrame, onAround, onNone, onDone, onCancel }: FixSyncProps) {
    const step = (direction: 1 | -1, repeated: boolean) => {
        if (moving === 'both') onStepBoth(direction, repeated);
        else moveOne(sides[moving], direction, repeated, () => onMove(moving));
    };
    const stepRef = useRef(step);
    useEffect(() => { stepRef.current = step; });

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
        <div role="group" aria-label="Fix the sync" className="w-full max-w-2xl px-3 pt-1 pb-3 rounded-3xl bg-surface-muted border border-white/15">
            <div className="flex items-center gap-2" onPointerDown={() => onMove('both')}>
                <span className="shrink-0 pl-2 text-sm font-semibold text-foreground">Both</span>
                <div className="flex-1 min-w-0"><Row name="Both" onStep={onStepBoth}>{bothBar}</Row></div>
            </div>
            <p role="status" className="mt-1 text-center text-sm text-muted-foreground">{message}</p>
            <div className="mt-2 flex flex-wrap justify-center gap-2">
                {(changed || !saved) && <button type="button" onClick={onCancel} disabled={busy} className={plain}>Cancel</button>}
                {changed ? (
                    <>
                        <button type="button" onClick={onAround} disabled={busy} className={plain}>Fix the frames around too</button>
                        <button type="button" onClick={onFrame} disabled={busy} className={main}>Fix this frame</button>
                    </>
                ) : (
                    <>
                        <button type="button" onClick={onNone} disabled={busy} title="This shot will no longer be compared" className={plain}>{busy ? 'Looking for the shot…' : 'This shot has no drawings'}</button>
                        <button type="button" onClick={onDone} disabled={busy} className={main}>{saved ? 'Done' : 'Already in sync'}</button>
                    </>
                )}
            </div>
        </div>
    );
}
