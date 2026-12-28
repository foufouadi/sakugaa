"use client";

import { LoaderCircle, Pause, Play } from "lucide-react";
import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { isPending, type FixState } from "@/lib/sync-fix";

/**
 * Corriger le calage, une chose à la fois. « pick » : on s'arrête là où ça ne va pas, et l'on touche le côté dont on cherche
 * la paire. « find » : ce côté ne bouge plus, la barre ne bouge que l'autre. « wait » : le reste du clip suit. « result » : il se
 * joue tout seul, et ne part que si on l'envoie ; on peut d'abord corriger d'autres images.
 */
export type FixPhase = 'pick' | 'find' | 'wait' | 'result';
/** « still » : côté qui ne bouge plus, à gauche (0) ou à droite (1). « going » : il garde ce résultat, et cherche une autre image à corriger. */
export const phaseOf = (state: FixState, still: 0 | 1 | null, going: boolean): FixPhase => (still !== null ? 'find' : isPending(state) ? 'wait' : state.unsent && !going ? 'result' : 'pick');

/** Ce que l'on cherche en partant de ce côté ; « drawn » : à droite, ce sont bien des dessins. */
const findFrom = (side: 0 | 1, drawn: boolean) => (!drawn ? 'Find its match' : side ? 'Find it in the animation' : 'Find its drawing');

/** L'étape en cours, au-dessus des deux vidéos. */
export function FixStepTitle({ phase, still, drawn }: { phase: FixPhase; still: 0 | 1 | null; drawn: boolean }) {
    const [number, title] = phase === 'pick' ? [1, 'Stop where it\'s off'] : phase === 'find' ? [2, findFrom(still ?? 0, drawn)] : [3, phase === 'wait' ? 'Lining it up…' : 'Is it better now?'];
    return (
        <h2 role="status" className="shrink-0 flex items-center justify-center gap-2.5 pb-2.5 lg:pb-3 text-lg lg:text-xl font-bold text-foreground">
            <span aria-hidden="true" className="w-7 h-7 shrink-0 grid place-items-center rounded-full bg-foreground text-background text-sm">{number}</span>
            {title}
        </h2>
    );
}

/** Sous chaque vidéo à la première étape : partir de ce côté. « isEmpty » : il n'y a rien ici, donc rien à chercher. */
export function PickSide({ side, drawn, isEmpty, onPick }: { side: 0 | 1; drawn: boolean; isEmpty?: (() => boolean) | undefined; onPick: () => void }) {
    const ref = useRef<HTMLButtonElement>(null);
    useEffect(() => {
        if (!isEmpty) return;
        let request = 0;
        const update = () => {
            request = requestAnimationFrame(update);
            if (ref.current) ref.current.hidden = isEmpty();
        };
        request = requestAnimationFrame(update);
        return () => cancelAnimationFrame(request);
    }, [isEmpty]);
    return (
        <button ref={ref} type="button" onClick={onPick} title="Keep this one still, and look for what goes with it"
            className="btn-smooth h-full px-4 rounded-full bg-foreground text-background text-sm font-bold whitespace-nowrap hover:bg-white touch-manipulation [&[hidden]]:hidden">
            {findFrom(side, drawn)}
        </button>
    );
}

/** Sous le côté qui ne bouge plus. */
export const StaysStill = () => <span className="px-3 py-1 rounded-full bg-white/10 text-[13px] text-foreground">Stays still</span>;

/** À côté du nom de la barre : tout le clip, ou seulement la scène dessinée. */
export function WholeClip({ whole, onChange }: { whole: boolean; onChange: (whole: boolean) => void }) {
    return (
        <button type="button" onClick={() => onChange(!whole)} title={whole ? 'The bar covers only the part with drawings' : 'The bar covers the whole clip'}
            className="btn-smooth h-7 px-3 rounded-full border border-white/15 text-foreground whitespace-nowrap hover:border-white/35 touch-manipulation">{whole ? 'Just this scene' : 'Whole clip'}</button>
    );
}

/** « off » : grisé, mais le clavier reste dessus, car il va resservir. */
function Action({ off = false, main = false, ...props }: Pick<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick' | 'title' | 'children'> & { off?: boolean; main?: boolean }) {
    return (
        <button {...props} type="button" aria-disabled={off} onClick={off ? undefined : props.onClick}
            className={`btn-smooth h-11 px-4 flex items-center justify-center gap-2 rounded-full text-sm font-semibold whitespace-nowrap touch-manipulation aria-disabled:opacity-40 aria-disabled:pointer-events-none ${main ? 'max-sm:flex-1 sm:min-w-32 bg-foreground text-background hover:bg-white' : 'border border-white/15 text-foreground hover:border-white/35'}`} />
    );
}

interface FixSyncProps {
    state: FixState;
    phase: FixPhase;
    still: 0 | 1 | null;
    drawn: boolean;
    playing: boolean;
    /** La barre qui bouge les images, aux deux premières étapes. */
    bar: ReactNode;
    /** Les dessins qu'il vient de retirer ne servaient déjà nulle part. */
    unused: boolean;
    /** Première et dernière image restées sans dessin après son dernier choix ; null après un autre choix. */
    emptied: () => [number, number] | null;
    onPlay: () => void;
    onCancel: () => void;
    /** Retour à la première étape. */
    onBack: () => void;
    /** Les deux images affichées vont ensemble. */
    onMatch: () => void;
    /** Ce côté n'a rien en face ; absent tant qu'il n'y a pas de calage. */
    onNone: (() => void) | null;
    /** Une seule image vient d'être vidée : vider tout son plan. */
    onShot: (() => void) | null;
    /** Annule ce résultat, et cherche encore. */
    onRetry: () => void;
    /** Garde ce résultat, et passe à une autre image. */
    onAnother: () => void;
    /** Défait le dernier choix gardé ou, avant le premier, la correction d'un autre visiteur. */
    onUndo: () => void;
    /** Envoie ce qui vient d'être revu, et ferme l'outil. */
    onSend: () => void;
}

/** Sous les deux vidéos : la barre, et les boutons de l'étape. */
export function FixSync({ state, phase, still, drawn, playing, bar, unused, emptied, onPlay, onCancel, onBack, onMatch, onNone, onShot, onRetry, onAnother, onUndo, onSend }: FixSyncProps) {
    const percent = Math.round(state.share * 100);
    const { fixes } = state.fixed;
    /** Corrections gardées, pas encore envoyées. */
    const waiting = phase === 'pick' && state.unsent;
    const none = phase === 'result' ? emptied() : null;
    const [first, last] = none ?? [0, 0];
    const note = phase === 'pick' && state.step === 'empty' ? 'That would leave nothing to compare.'
        : waiting ? 'Your fix is kept. Fix another spot, or send it.'
        : phase === 'find' && unused ? (drawn ? 'This drawing is already left out.' : 'This part is already left out.')
            : none && `${first === last ? `Frame ${first} has` : `Frames ${first} to ${last} have`} no ${drawn ? 'drawing' : 'match'} now.`;
    return (
        <div role="group" aria-label="Fix the sync" className="w-full max-w-3xl flex flex-col gap-4 [@media(max-height:30rem)]:gap-2.5">
            <div className="min-h-16 flex flex-col justify-center gap-1.5">
                {note && (
                    <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
                        <p role="status" className="text-center text-sm font-semibold text-foreground">{note}</p>
                        {phase === 'result' && onShot && (
                            <button type="button" onClick={onShot} title="Nothing in this whole shot has a match"
                                className="btn-smooth h-8 px-3 rounded-full border border-white/15 text-[13px] text-foreground whitespace-nowrap hover:border-white/35 touch-manipulation">Same for the whole shot</button>
                        )}
                    </div>
                )}
                {phase === 'pick' || phase === 'find' ? bar : phase === 'wait' ? (
                    <div className="flex flex-col items-center gap-3">
                        <p className="flex items-center gap-2 text-sm text-muted-foreground">
                            <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />
                            {state.step === 'reading' ? 'Reading both videos…' : state.more ? 'The other shots follow…' : 'The rest of the shot follows…'}
                        </p>
                        <div role="progressbar" aria-label="Lining up" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className="w-full max-w-md h-1 rounded-full overflow-hidden bg-white/15">
                            <div className="h-full bg-foreground transition-[width] duration-300" style={{ width: `${percent}%` }} />
                        </div>
                    </div>
                ) : (
                    <button type="button" onClick={onPlay} title="Space" className="btn-smooth self-center h-10 px-4 flex items-center gap-2 rounded-full text-sm font-semibold text-muted-foreground hover:text-foreground touch-manipulation">
                        {playing ? <Pause size={14} className="fill-current" aria-hidden="true" /> : <Play size={14} className="fill-current" aria-hidden="true" />}
                        {playing ? 'Pause' : 'Play it again'}
                    </button>
                )}
            </div>
            <div className="flex items-center gap-2 sm:justify-end">
                {phase === 'pick' && <>
                    <Action onClick={onCancel} title="Close without sending anything">Cancel</Action>
                    {waiting ? <Action onClick={onUndo} title="Undo your last fix">Undo</Action>
                        : state.canUndo && !fixes.length && <Action onClick={onUndo} title="Go back to the sync from before another visitor's fix">Undo their fix</Action>}
                    {waiting && <Action main onClick={onSend} off={!state.seen && fixes.length > 0}>Send it</Action>}
                </>}
                {phase === 'find' && <>
                    <Action onClick={onBack}>Back</Action>
                    {onNone && <Action onClick={onNone}>{!drawn ? 'No match' : still ? 'It\'s not there' : 'No drawing'}</Action>}
                    <Action main onClick={onMatch} title="These two go together">Done</Action>
                </>}
                {phase === 'wait' && <Action onClick={onRetry}>Back</Action>}
                {phase === 'result' && <>
                    {fixes.length ? <Action onClick={onRetry} title="Undo this and keep looking">Try again</Action> : <Action onClick={onCancel}>Cancel</Action>}
                    {fixes.length > 0 && <Action onClick={onAnother} off={!state.seen} title="Keep this, and fix another spot before sending">Fix another</Action>}
                    {/* Il ne part qu'une fois revu, sauf quand on a seulement défait la correction d'un autre. */}
                    <Action main onClick={onSend} off={!state.seen && fixes.length > 0}>Send it</Action>
                </>}
            </div>
        </div>
    );
}
