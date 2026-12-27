"use client";

import { ChevronLeft, ChevronRight, LoaderCircle, Pause, Play } from "lucide-react";
import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode, type RefObject } from "react";
import { iconButton, type ClipPlayerHandle } from "@/components/clip-player";
import { HoldButton } from "@/components/hold-button";
import type { Frames } from "@/lib/frame-reader";
import { isPending, type FixState } from "@/lib/sync-fix";

const plain = "px-2.5 sm:px-4 text-[13px] sm:text-sm border border-white/15 text-foreground hover:border-white/35";

/** « off » : grisé, mais le clavier reste dessus, car il va resservir. */
function Action({ off = false, className, onClick, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { off?: boolean }) {
    return (
        <button {...props} type="button" aria-disabled={off} onClick={off ? undefined : onClick}
            className={`btn-smooth h-10 rounded-full font-semibold whitespace-nowrap touch-manipulation aria-disabled:opacity-40 aria-disabled:pointer-events-none ${className}`} />
    );
}

type Step = (direction: 1 | -1, repeated: boolean) => void;

interface RowProps {
    title: string;
    /** Ce que déplacent les flèches, pour un lecteur d'écran. */
    name: string;
    /** Numéro de l'image ; sur un grand écran, il est au-dessus de la vidéo. */
    count: ReactNode;
    /** Bouton posé devant la barre. */
    first?: ReactNode;
    onStep: Step;
    children: ReactNode;
}

/** Une barre et ses flèches, sous ce qu'il y a à faire avec. */
function Row({ title, name, count, first, onStep, children }: RowProps) {
    return (
        <div role="group" aria-label={title} className="grid grid-cols-[1fr_auto] items-center gap-x-3 sm:grid-cols-[13rem_1fr_auto] lg:grid-cols-[13rem_1fr]">
            <p aria-hidden="true" className="text-sm font-semibold text-foreground">{title}</p>
            <div aria-hidden="true" className="flex sm:order-last sm:min-w-28 lg:hidden">{count}</div>
            <div className="col-span-2 sm:col-span-1 flex items-center gap-1">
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

const ALL_GOOD = 'All good? Send it, and the next visitors get it too.';
function messageOf({ step, more, fixed, seen }: FixState): string {
    const follow = fixed.fixes.at(-1)?.none ? 'No drawing here, got it.' : more ? 'This shot and others now follow.' : 'This shot now follows.';
    switch (step) {
        case 'start': return 'One frame is enough: the rest follows.';
        case 'choosing': return 'Stop when both images match.';
        case 'reading': return 'Reading both videos…';
        case 'working': return more ? 'Lining up the other shots…' : 'Lining up the rest…';
        case 'done': return seen ? ALL_GOOD : `${follow} Take a look.`;
        case 'around': return seen ? ALL_GOOD : 'The frames around it moved too. Take a look.';
        case 'undone': return 'Undone.';
        case 'empty': return 'That would leave nothing to compare.';
    }
}

const isBusy = ({ step }: FixState) => step === 'reading' || step === 'working';

/** Où en est la correction ; pendant un calcul, une barre avance. */
function Status({ state }: { state: FixState }) {
    const busy = isBusy(state);
    const percent = Math.round(state.share * 100);
    return (
        <div className="flex min-h-10 flex-col justify-center gap-1.5 sm:min-w-52 sm:flex-1">
            <div className={`flex items-center gap-2 text-sm ${busy ? 'font-semibold text-foreground' : 'text-muted-foreground'}`}>
                <p role="status">{messageOf(state)}</p>
                {busy && <span aria-hidden="true" className="ml-auto tabular-nums">{percent}%</span>}
            </div>
            {busy && (
                <div role="progressbar" aria-label="Lining up" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className="h-1.5 rounded-full bg-white/15 overflow-hidden">
                    <div className="h-full rounded-full bg-foreground transition-[width] duration-300" style={{ width: `${percent}%` }} />
                </div>
            )}
        </div>
    );
}

interface FixSyncProps extends DrawingBarProps {
    state: FixState;
    /** À droite, une autre version terminée et non des dessins. */
    drawings: boolean;
    playing: boolean;
    onPlay: () => void;
    /** Barre des deux côtés à la fois. */
    bothBar: ReactNode;
    /** Numéro de l'image affichée de chaque côté. */
    counts: [ReactNode, ReactNode];
    onStepBoth: Step;
    onStepDrawings: Step;
    onNone: () => void;
    onUndo: () => void;
    onCancel: () => void;
    /** Envoie ce qui vient d'être revu, et ferme l'outil. */
    onSend: () => void;
}

/**
 * Corriger le calage : on s'arrête sur une image décalée, on trouve son dessin, et le reste du clip suit. Le résultat
 * se revoit avant de partir, et rien ne part si l'on annule.
 */
export function FixSync({ state, drawings, playing, onPlay, bothBar, counts, onStepBoth, onStepDrawings, onNone, onUndo, onCancel, onSend, ...bar }: FixSyncProps) {
    // La correction d'un autre visiteur, tant qu'on n'y a pas touché : la défaire ramène le calage d'avant elle.
    const theirs = state.canUndo && !state.fixed.fixes.length;
    // Tout est défait : il n'y a rien à revoir.
    const isBack = state.unsent && !state.fixed.fixes.length;
    const isReady = isBack || (state.unsent && state.seen);
    return (
        <div role="group" aria-label="Fix the sync" className="relative w-full max-w-3xl px-3 sm:px-4 py-2.5 sm:py-3 rounded-2xl sm:rounded-3xl bg-surface-muted border border-white/15">
            <Row
                title={state.fixed.pieces ? '1. Stop on a frame that\'s off' : '1. Stop on a frame you recognise'}
                name="both sides"
                count={counts[0]}
                onStep={onStepBoth}
                first={
                    <button type="button" onClick={onPlay} aria-label={playing ? 'Pause' : 'Play'} title="Play or pause (space)" className="btn-smooth w-9 h-9 flex items-center justify-center rounded-full bg-foreground text-background touch-manipulation">
                        {playing ? <Pause size={16} className="fill-current" aria-hidden="true" /> : <Play size={16} className="fill-current" aria-hidden="true" />}
                    </button>
                }
            >
                {bothBar}
            </Row>
            <Row title={drawings ? '2. Find its drawing' : '2. Find the same frame here'} name="drawings only" count={counts[1]} onStep={onStepDrawings}>
                <DrawingBar {...bar} />
            </Row>
            <div className="mt-1 flex flex-col gap-1.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-4">
                <Status state={state} />
                <div className="flex flex-wrap justify-between gap-1.5 sm:gap-2">
                    <Action onClick={onCancel} title="Close without sending anything" className={plain}>Cancel</Action>
                    <Action onClick={onUndo} off={!state.canUndo} className={plain}>{theirs ? 'Undo their fix' : 'Undo'}</Action>
                    <Action onClick={onNone} off={!state.fixed.pieces} className={plain}>No drawing here</Action>
                </div>
                <Action onClick={isReady ? onSend : onPlay} off={!state.unsent || isPending(state) || (!isReady && playing)} className="flex items-center justify-center gap-2 px-4 text-sm sm:min-w-28 bg-foreground text-background hover:bg-white">
                    {isBack ? 'Done' : isReady ? 'Send it' : isBusy(state)
                        ? <><LoaderCircle size={16} className="animate-spin" aria-hidden="true" />Please wait…</>
                        : <><Play size={14} className="fill-current" aria-hidden="true" />Check it</>}
                </Action>
            </div>
        </div>
    );
}
