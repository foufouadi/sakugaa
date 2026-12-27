"use client";

import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import { iconButton, type ClipPlayerHandle } from "@/components/clip-player";
import { HoldButton } from "@/components/hold-button";
import type { Frames } from "@/lib/frame-reader";
import type { FixState } from "@/lib/sync-fix";

const button = "btn-smooth h-10 px-4 sm:px-5 rounded-full text-sm font-semibold whitespace-nowrap touch-manipulation disabled:opacity-40";
const plain = `${button} border border-white/15 text-foreground hover:border-white/35 disabled:hover:border-white/15`;

type Step = (direction: 1 | -1, repeated: boolean) => void;

/** Une barre et ses flèches, sous ce qu'il y a à faire avec. */
function Row({ title, name, first, onStep, children }: { title: string; name: string; /** Bouton posé devant la barre. */ first?: ReactNode; onStep: Step; children: ReactNode }) {
    return (
        <div role="group" aria-label={title} className="lg:grid lg:grid-cols-[13rem_1fr] lg:items-center">
            <p aria-hidden="true" className="text-sm font-semibold text-foreground">{title}</p>
            <div className="flex items-center gap-1">
                <span className="w-9 shrink-0">{first}</span>
                <HoldButton className={iconButton} onStep={repeated => onStep(-1, repeated)} aria-label={`Previous frame, ${name}`} title="Previous frame">
                    <ChevronLeft size={24} aria-hidden="true" />
                </HoldButton>
                {children}
                <HoldButton className={iconButton} onStep={repeated => onStep(1, repeated)} aria-label={`Next frame, ${name}`} title="Next frame">
                    <ChevronRight size={24} aria-hidden="true" />
                </HoldButton>
            </div>
        </div>
    );
}

interface DrawingBarProps {
    player: RefObject<ClipPlayerHandle | null>;
    /** Numéros des images de ce côté ; null tant que la vidéo n'est pas prête. */
    frames: () => Frames | null;
    onMove: (order: number) => void;
}

/** Barre des dessins seuls : une position par image. */
function DrawingBar({ player, frames, onMove }: DrawingBarProps) {
    const ref = useRef<HTMLInputElement>(null);
    const framesRef = useRef(frames);
    useEffect(() => { framesRef.current = frames; });

    useEffect(() => {
        let request = 0;
        const update = () => {
            request = requestAnimationFrame(update);
            const [slider, side, frames] = [ref.current, player.current, framesRef.current()];
            if (!slider || !side || !frames) return;
            const order = frames.at(side.time());
            slider.max = String(frames.count);
            slider.value = String(order + 1);
            slider.style.setProperty('--played', `${frames.count > 1 ? order / (frames.count - 1) * 100 : 0}%`);
        };
        request = requestAnimationFrame(update);
        return () => cancelAnimationFrame(request);
    }, [player]);

    return (
        <input ref={ref} type="range" min={1} max={1} step={1} defaultValue={1} aria-label="Frame of the drawings only" data-drawings className="frame-slider"
            onInput={event => onMove(Number(event.currentTarget.value) - 1)} />
    );
}

function messageOf({ step, more, read, fixed }: FixState): string {
    const follow = more ? 'This shot and others now follow.' : 'This shot now follows.';
    switch (step) {
        case 'start': return 'One frame is enough: the rest follows.';
        case 'choosing': return 'Stop when both images match.';
        case 'reading': return `Reading both videos… ${Math.round(read * 100)}%`;
        case 'working': return 'Lining up the rest…';
        case 'done': return `${fixed.fixes.at(-1)?.none ? 'No drawing here, got it.' : follow} Press play to check.`;
        case 'around': return 'The frames around it moved too. Press play to check.';
        case 'undone': return 'Undone.';
        case 'empty': return 'That would leave nothing to compare.';
    }
}

interface FixSyncProps extends DrawingBarProps {
    state: FixState;
    /** À droite, une autre version terminée et non des dessins. */
    drawings: boolean;
    playing: boolean;
    onPlay: () => void;
    /** Barre des deux côtés à la fois. */
    bothBar: ReactNode;
    onStepBoth: Step;
    onStepDrawings: Step;
    onNone: () => void;
    onUndo: () => void;
    onDone: () => void;
}

/** Corriger le calage : on s'arrête sur une image décalée, on trouve son dessin, et le reste du plan suit. */
export function FixSync({ state, drawings, playing, onPlay, bothBar, onStepBoth, onStepDrawings, onNone, onUndo, onDone, ...bar }: FixSyncProps) {
    // La correction d'un autre visiteur, tant qu'on n'y a pas touché : la défaire ramène le calage d'avant elle.
    const theirs = state.canUndo && !state.fixed.fixes.length;
    return (
        <div role="group" aria-label="Fix the sync" className="w-full max-w-3xl px-4 py-3 rounded-3xl bg-surface-muted border border-white/15">
            <Row
                title={state.fixed.pieces ? '1. Stop on a frame that\'s off' : '1. Stop on a frame you recognise'}
                name="both sides"
                onStep={onStepBoth}
                first={
                    <button type="button" onClick={onPlay} aria-label={playing ? 'Pause' : 'Play'} title="Play or pause (space)" className="btn-smooth w-9 h-9 flex items-center justify-center rounded-full bg-foreground text-background touch-manipulation">
                        {playing ? <Pause size={16} className="fill-current" aria-hidden="true" /> : <Play size={16} className="fill-current" aria-hidden="true" />}
                    </button>
                }
            >
                {bothBar}
            </Row>
            <Row title={drawings ? '2. Find its drawing' : '2. Find the same frame here'} name="drawings only" onStep={onStepDrawings}>
                <DrawingBar {...bar} />
            </Row>
            <div className="mt-1 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 lg:justify-between">
                <p role="status" className="min-h-5 text-sm text-muted-foreground">{messageOf(state)}</p>
                <div className="flex gap-2">
                    <button type="button" onClick={onUndo} disabled={!state.canUndo} className={plain}>{theirs ? 'Undo their fix' : 'Undo'}</button>
                    <button type="button" onClick={onNone} disabled={!state.fixed.pieces} className={plain}>No drawing here</button>
                    <button type="button" onClick={onDone} className={`${button} bg-foreground text-background hover:bg-white`}>Done</button>
                </div>
            </div>
        </div>
    );
}
