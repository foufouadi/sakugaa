"use client";

import { LoaderCircle, Pause, Play } from "lucide-react";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { isPending, type FixState } from "@/lib/sync-fix";

const plain = "px-3 sm:px-4 text-[13px] sm:text-sm border border-white/15 text-foreground hover:border-white/35";

/** « off » : grisé, mais le clavier reste dessus, car il va resservir. */
function Action({ off = false, className, onClick, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { off?: boolean }) {
    return (
        <button {...props} type="button" aria-disabled={off} onClick={off ? undefined : onClick}
            className={`btn-smooth h-10 rounded-full font-semibold whitespace-nowrap touch-manipulation aria-disabled:opacity-40 aria-disabled:pointer-events-none ${className}`} />
    );
}

interface FixSyncProps {
    state: FixState;
    /** Chaque côté bouge seul : le visiteur cherche deux images qui vont ensemble. */
    free: boolean;
    /** Côté figé, à gauche (0) ou à droite (1). */
    frozen: 0 | 1 | null;
    /** Les dessins qu'il vient de retirer ne servaient déjà nulle part. */
    unused: boolean;
    /** Première et dernière image restées sans dessin après son dernier choix ; null après un autre choix. */
    emptied: () => [number, number] | null;
    /** À droite, une autre version terminée et non des dessins. */
    drawings: boolean;
    playing: boolean;
    /** Dessins proposés pour l'image affichée ; absents si les vidéos ne se lisent pas. */
    guesses: ReactNode;
    onPlay: () => void;
    /** Les deux images affichées vont ensemble. */
    onMatch: () => void;
    onUndo: () => void;
    onCancel: () => void;
    /** Envoie ce qui vient d'être revu, et ferme l'outil. */
    onSend: () => void;
}

/** Ce qu'il y a à faire maintenant, en une phrase. */
function messageOf({ state: { step, more, seen, unsent }, free, frozen, unused, emptied, drawings, playing, guesses }: Pick<FixSyncProps, 'state' | 'free' | 'frozen' | 'unused' | 'emptied' | 'drawings' | 'playing' | 'guesses'>): string {
    const start = guesses ? 'Stop where it\'s off. Tap the match, or freeze a side and move the other.' : 'Stop where it\'s off, freeze one side, then move the other.';
    if (unused) return drawings ? 'These drawings are already left out.' : 'This part is already left out.';
    if (frozen !== null) {
        if (!drawings) return 'One side is frozen. Move the other until they match.';
        return frozen ? 'Drawings frozen. Move the animation to match.' : 'Animation frozen. Move the drawings to match.';
    }
    if (free) return 'Both move together again. Do they match?';
    switch (step) {
        case 'start': return start;
        case 'reading': return 'Reading both videos…';
        case 'working': return more ? 'Lining up the other shots…' : 'Lining up the rest…';
        case 'empty': return 'That would leave nothing to compare.';
        case 'undone': return unsent ? 'Undone.' : `Undone. ${start}`;
    }
    const none = emptied();
    if (none) return none[0] === none[1] ? `Frame ${none[0]} now has nothing next to it. Right?` : `Frames ${none[0]} to ${none[1]} now have nothing next to them. Right?`;
    return playing && !seen ? 'Here\'s the result.' : `Does it line up now? ${guesses ? 'If not, tap another one.' : 'If not, freeze a side and move the other.'}`;
}

/**
 * Corriger le calage : on s'arrête sur une image décalée, puis on bouge un côté ou l'autre jusqu'à ce que les deux images
 * aillent ensemble, ou l'on touche le bon dessin parmi ceux qui sont proposés (voir guesses.tsx). Chaque côté a ses commandes sous son image (voir film-bar.tsx) ; ici, ce qu'il y a à faire, et un seul
 * bouton principal. Rien n'est calculé avant « These match », le résultat se joue ensuite tout seul, et rien ne part si l'on annule.
 */
export function FixSync(props: FixSyncProps) {
    const { state, free, playing, guesses, onPlay, onMatch, onUndo, onCancel, onSend } = props;
    const busy = !free && isPending(state);
    const percent = Math.round(state.share * 100);
    // La correction d'un autre visiteur, tant qu'on n'y a pas touché : la défaire ramène le calage d'avant elle.
    const theirs = !free && state.canUndo && !state.fixed.fixes.length;
    // Tout est défait : il n'y a rien à revoir.
    const isBack = state.unsent && !state.fixed.fixes.length;
    const main = busy ? { label: 'Please wait…', icon: <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />, run: onPlay, off: true }
        : free || !state.unsent ? { label: 'These match', run: onMatch, off: !free }
            : isBack ? { label: 'Done', run: onSend, off: false }
                : state.seen || playing ? { label: 'Send it', run: onSend, off: !state.seen }
                    : { label: 'Check it', icon: <Play size={14} className="fill-current" aria-hidden="true" />, run: onPlay, off: false };
    return (
        <div role="group" aria-label="Fix the sync" className="relative w-full max-w-3xl overflow-hidden px-3 sm:px-4 py-2.5 sm:py-3 rounded-2xl sm:rounded-3xl bg-surface-muted border border-white/15 flex flex-col gap-2">
            {guesses}
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-x-4">
                <p role="status" className="flex min-h-5 sm:flex-1 items-center text-sm font-semibold text-foreground text-pretty">{messageOf(props)}</p>
                <div className="flex items-center gap-1.5 sm:gap-2">
                    <Action onClick={onCancel} title="Close without sending anything" className={plain}>Cancel</Action>
                    <Action onClick={onUndo} off={!state.canUndo && !(free && state.fixed.pieces)} className={plain}>{theirs ? 'Undo their fix' : 'Undo'}</Action>
                    <button type="button" onClick={onPlay} aria-label={`${playing ? 'Pause' : 'Play'} ${props.frozen === null ? 'both' : 'the side that moves'}`} title={props.frozen === null ? 'Play or pause both (space)' : 'Play or pause the side that moves (space)'} className="btn-smooth w-10 h-10 shrink-0 flex items-center justify-center rounded-full border border-white/15 text-foreground hover:border-white/35 touch-manipulation">
                        {playing ? <Pause size={16} className="fill-current" aria-hidden="true" /> : <Play size={16} className="fill-current" aria-hidden="true" />}
                    </button>
                    <Action onClick={main.run} off={main.off} className="flex flex-1 items-center justify-center gap-2 px-3 sm:px-4 text-sm sm:min-w-32 bg-foreground text-background hover:bg-white">
                        {main.icon}{main.label}
                    </Action>
                </div>
            </div>
            {busy && (
                <div role="progressbar" aria-label="Lining up" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className="absolute inset-x-0 bottom-0 h-1 bg-white/15">
                    <div className="h-full bg-foreground transition-[width] duration-300" style={{ width: `${percent}%` }} />
                </div>
            )}
        </div>
    );
}
