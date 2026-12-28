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
    /** Dit que ce côté n'a rien en face ; null tant qu'il n'y a pas de calage. */
    none: { label: string; title: string; run: () => void } | null;
    /** Bouton posé devant la barre. */
    first?: ReactNode;
    onStep: Step;
    children: ReactNode;
}

/** Une barre et ses flèches, sous ce qu'il y a à faire avec. */
function Row({ title, name, count, none, first, onStep, children }: RowProps) {
    return (
        <div role="group" aria-label={title} className="grid grid-cols-[1fr_auto] items-center gap-x-3 sm:grid-cols-[13rem_1fr_auto] lg:grid-cols-[13rem_1fr]">
            <div className="flex min-h-8 items-center gap-2.5">
                <p aria-hidden="true" className="text-sm font-semibold text-foreground">{title}</p>
                {none && (
                    <button type="button" onClick={none.run} title={none.title} aria-label={`${title}: ${none.label}`}
                        className="btn-smooth h-8 px-3 rounded-full border border-white/15 text-[13px] text-muted-foreground whitespace-nowrap hover:border-white/35 hover:text-foreground touch-manipulation">
                        {none.label}
                    </button>
                )}
            </div>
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
function messageOf({ step, more, seen }: FixState, emptied: [number, number] | null): string {
    const follow = emptied ? `Frames ${emptied[0]} to ${emptied[1]} have no drawings now.` : more ? 'This shot and others now follow.' : 'This shot now follows.';
    switch (step) {
        case 'start': return 'Stop on a frame that\'s off, then move the drawings.';
        case 'reading': return 'Reading both videos…';
        case 'working': return more ? 'Lining up the other shots…' : 'Lining up the rest…';
        case 'done': return seen ? ALL_GOOD : `${follow} Take a look.`;
        case 'around': return seen ? ALL_GOOD : 'The frames around it moved too. Take a look.';
        case 'undone': return 'Undone.';
        case 'empty': return 'That would leave nothing to compare.';
    }
}

/** Où en est la correction ; pendant un calcul, une barre avance. */
function Status({ state, free, unused, emptied }: Pick<FixSyncProps, 'state' | 'free' | 'unused' | 'emptied'>) {
    const busy = !free && isPending(state);
    const percent = Math.round(state.share * 100);
    return (
        <div className="flex min-h-10 flex-col justify-center gap-1.5 sm:min-w-52 sm:flex-1">
            <div className={`flex items-center gap-2 text-sm ${busy || free ? 'font-semibold text-foreground' : 'text-muted-foreground'}`}>
                <p role="status">{unused ? 'These drawings are already left out.' : free ? 'Move either side until both images match.' : messageOf(state, emptied())}</p>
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
    /** Chaque côté bouge seul : le visiteur cherche deux images qui vont ensemble. */
    free: boolean;
    /** Les dessins qu'il vient de retirer ne servaient déjà nulle part. */
    unused: boolean;
    /** Première et dernière image restées sans dessin après « Not drawn » ou « Not in the clip » ; null après un autre choix. */
    emptied: () => [number, number] | null;
    /** À droite, une autre version terminée et non des dessins. */
    drawings: boolean;
    playing: boolean;
    onPlay: () => void;
    /** Barre des deux côtés à la fois, ou de l'animation seule quand ils sont libres. */
    bothBar: ReactNode;
    /** Numéro de l'image affichée de chaque côté. */
    counts: [ReactNode, ReactNode];
    onStepBoth: Step;
    onStepDrawings: Step;
    /** Les deux images affichées vont ensemble. */
    onMatch: () => void;
    /** Le plan affiché de ce côté n'a rien en face. */
    onNone: (side: 'animation' | 'drawings') => void;
    onUndo: () => void;
    onCancel: () => void;
    /** Envoie ce qui vient d'être revu, et ferme l'outil. */
    onSend: () => void;
}

/**
 * Corriger le calage : on s'arrête sur une image décalée, puis on bouge un côté ou l'autre jusqu'à ce que les deux images
 * aillent ensemble. Rien n'est calculé avant « These match » ; le résultat se revoit avant de partir, et rien ne part si l'on annule.
 */
export function FixSync({ state, free, unused, emptied, drawings, playing, onPlay, bothBar, counts, onStepBoth, onStepDrawings, onMatch, onNone, onUndo, onCancel, onSend, ...bar }: FixSyncProps) {
    // La correction d'un autre visiteur, tant qu'on n'y a pas touché : la défaire ramène le calage d'avant elle.
    const theirs = !free && state.canUndo && !state.fixed.fixes.length;
    // Tout est défait : il n'y a rien à revoir.
    const isBack = state.unsent && !state.fixed.fixes.length;
    const isReady = isBack || (state.unsent && state.seen);
    const other = drawings ? 'Drawings' : 'Other version';
    const noneOf = (side: 'animation' | 'drawings', label: string, title: string) => (state.fixed.pieces ? { label: drawings ? label : 'No match', title, run: () => onNone(side) } : null);
    /** Un seul bouton à la fois, celui de l'étape en cours. */
    const main = free || (!state.unsent && !isPending(state)) ? { label: 'These match', run: onMatch, off: !free }
        : isPending(state) ? { label: 'Please wait…', icon: <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />, run: onPlay, off: true }
            : isReady ? { label: isBack ? 'Done' : 'Send it', run: onSend, off: false }
                : { label: 'Check it', icon: <Play size={14} className="fill-current" aria-hidden="true" />, run: onPlay, off: playing };
    return (
        <div role="group" aria-label="Fix the sync" className="relative w-full max-w-3xl px-3 sm:px-4 py-2.5 sm:py-3 rounded-2xl sm:rounded-3xl bg-surface-muted border border-white/15">
            <Row
                title="Animation"
                none={noneOf('animation', 'Not drawn', 'This shot has nothing to go with it on the other side')}
                name={free ? 'animation only' : 'both sides'}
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
            <Row title={other} none={noneOf('drawings', 'Not in the clip', 'This part is not in the animation')} name="drawings only" count={counts[1]} onStep={onStepDrawings}>
                <DrawingBar {...bar} />
            </Row>
            <div className="mt-1 flex flex-col gap-1.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-4">
                <Status state={state} free={free} unused={unused} emptied={emptied} />
                <div className="flex flex-wrap justify-between gap-1.5 sm:gap-2">
                    <Action onClick={onCancel} title="Close without sending anything" className={plain}>Cancel</Action>
                    <Action onClick={onUndo} off={!state.canUndo && !(free && state.fixed.pieces)} className={plain}>{theirs ? 'Undo their fix' : 'Undo'}</Action>
                </div>
                <Action onClick={main.run} off={main.off} className="flex items-center justify-center gap-2 px-4 text-sm sm:min-w-32 bg-foreground text-background hover:bg-white">
                    {main.icon}{main.label}
                </Action>
            </div>
        </div>
    );
}
