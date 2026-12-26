"use client";

import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import type { ClipPlayerHandle } from "@/components/clip-player";
import { FixSync, type Moving } from "@/components/fix-sync";
import type { MatchRecord, SentFix } from "@/lib/match-record";
import { rateMatch } from "@/lib/match-store";

export interface Correction { fixes: SentFix[]; result: MatchRecord }

interface MatchOpinionProps {
    pair: string;
    clips: [number, number];
    question: string;
    /** Aucun calage sûr : chaque vidéo a ses commandes, et on propose d'envoyer le sien. */
    manual?: boolean;
    /** Les deux côtés, et ce que l'on déplace pour corriger. */
    sides: { left: RefObject<ClipPlayerHandle | null>; right: RefObject<ClipPlayerHandle | null> };
    moving: Moving;
    onMove: (moving: Moving) => void;
    bothBar: ReactNode;
    onStepBoth: (direction: 1 | -1, repeated: boolean) => void;
    playing: boolean;
    onPlay: () => void;
    /** Un côté a été déplacé sans l'autre. */
    changed: boolean;
    /** Image de l'animation affichée, comptée à partir de 1. */
    frame: () => number;
    /** Début de la correction, correction gardée ou sans effet, puis fin : terminée ou abandonnée. */
    onFixing: (state: 'start' | 'kept' | 'back' | 'done' | 'cancelled') => void;
    /** Applique le calage affiché, à cette pose seule ou à tout son passage ; null si rien n'a été déplacé. Absent pour un dessin fixe. */
    applyMine?: ((alone: boolean) => Promise<Correction | null>) | undefined;
    /** L'image affichée, ou tout son plan, n'a pas de dessin ; null s'il ne resterait rien à comparer. */
    applyNone: (whole: boolean) => Promise<Correction | null>;
    /** Revient à la correction d'avant ; null s'il n'en reste aucune. */
    undoMine: () => Correction | null;
}

const small = "btn-smooth rounded-full border border-white/15 bg-surface-muted px-3 py-1 text-xs font-semibold text-foreground hover:border-white/35 touch-manipulation";
const FAILED = 'That didn\'t go through. Please try again later.';
/** Réponses données depuis l'ouverture du site : la question n'est pas reposée. */
const answered = new Set<string>();

/** La recherche peut se tromper : le visiteur dit si le résultat est bon et, sinon, montre le bon dessin. */
export function MatchOpinion({ pair, clips, question, manual = false, sides, moving, onMove, bothBar, onStepBoth, playing, onPlay, changed, frame, onFixing, applyMine, applyNone, undoMine }: MatchOpinionProps) {
    const [step, setStep] = useState<'ask' | 'manual' | 'fix' | 'end'>(() => (manual ? 'manual' : answered.has(pair) ? 'end' : 'ask'));
    const [message, setMessage] = useState(manual ? 'Lined them up yourself? Send it to me.' : '');

    const [busy, setBusy] = useState(false);
    /** Corrections gardées depuis l'ouverture. */
    const [count, setCount] = useState(0);
    const saved = count > 0;
    /** À envoyer en fin de correction, ou si la fenêtre se ferme avant. */
    const unsent = useRef<Correction | null>(null);
    /** Le « No » envoyé avant de corriger, à reprendre si tout était calé. */
    const refusal = useRef<Promise<boolean> | null>(null);

    const rate = async (good: boolean, mine?: Correction) => {
        const sent = await rateMatch(pair, clips, good, mine);
        if (sent) answered.add(pair);
        return sent;
    };
    const finish = (text: string) => { setMessage(text); setStep('end'); };
    const fix = () => {
        setMessage('');
        setCount(0);
        setStep('fix');
        onFixing('start');
    };
    const yes = async () => finish(await rate(true) ? 'Thanks!' : FAILED);
    const no = async () => {
        // L'avis part tout de suite : corriger ensuite reste facultatif.
        const sending = rate(false);
        if (applyMine) {
            refusal.current = sending;
            return fix();
        }
        finish(await sending ? 'Thanks, I\'ll take a look.' : FAILED);
    };
    const sendMine = async () => {
        const mine = await applyMine?.(false);
        if (!mine) return setMessage('Move one video first, then send.');
        finish('Fixed for you, thanks!');
        if (!await rate(false, mine)) setMessage('Fixed for you, but it couldn\'t be sent. Please try again later.');
    };
    /** Garde une correction et reste ouvert : il y a souvent plusieurs images à reprendre. */
    const keep = async (make: () => Promise<Correction | null>, done: string, nothing: string) => {
        setBusy(true);
        const mine = await make().catch(() => null);
        setBusy(false);
        if (!mine) {
            onFixing('back');
            return setMessage(nothing);
        }
        unsent.current = mine;
        setCount(count + 1);
        onFixing('kept');
        setMessage(done);
    };
    const undo = () => {
        unsent.current = undoMine();
        setCount(count - 1);
        onFixing(count > 1 ? 'kept' : 'start');
        setMessage('Your last fix is undone.');
    };
    const keepMine = (alone: boolean) => {
        const number = frame();
        void keep(async () => await applyMine?.(alone) ?? null, alone ? `Frame ${number} is fixed.` : `Frame ${number} and those around it are fixed.`, 'Both sides are back where they were: nothing to fix.');
    };
    const done = async () => {
        onFixing('done');
        const [mine, sent] = [unsent.current, refusal.current];
        unsent.current = null;
        refusal.current = null;
        finish(mine ? 'Fixed for you, thanks!' : 'Thanks!');
        await sent;
        if (mine && !await rate(false, mine)) setMessage('Fixed for you, but it couldn\'t be sent. Please try again later.');
        // Finalement, tout était calé : l'avis envoyé en ouvrant la correction est repris.
        else if (!mine && sent && !await rate(true)) setMessage(FAILED);
    };
    // Fenêtre fermée sans « Done » : les corrections gardées partent quand même.
    const leave = useRef(() => {});
    useEffect(() => { leave.current = () => { if (unsent.current) void rateMatch(pair, clips, false, unsent.current); }; });
    useEffect(() => () => leave.current(), []);
    const cancel = () => {
        onFixing('cancelled');
        // Une correction déjà gardée le reste : seul le déplacement en cours est abandonné.
        if (saved) setMessage('');
        else finish('');
    };

    if (step === 'fix') {
        const guide = changed ? 'When both images match, choose what to fix.' : 'Go to the frame that\'s off, then use the bar under one video to move it.';
        return (
            <FixSync
                sides={sides}
                moving={moving}
                onMove={choice => { setMessage(''); onMove(choice); }}
                bothBar={bothBar}
                onStepBoth={onStepBoth}
                changed={changed}
                saved={saved}
                busy={busy}
                message={changed ? guide : message || guide}
                onFrame={() => keepMine(true)}
                onAround={() => keepMine(false)}
                onNone={whole => {
                    const number = frame();
                    void keep(() => applyNone(whole), whole ? 'This whole shot is marked: no drawing.' : `Frame ${number} is marked: no drawing.`, 'That would leave nothing to compare.');
                }}
                onUndo={undo}
                playing={playing}
                onPlay={onPlay}
                onDone={() => void done()}
                onCancel={cancel}
            />
        );
    }
    const again = applyMine && !manual;
    if (step === 'end' && !message && !again) return null;
    return (
        <div role="status" className="flex flex-wrap items-center justify-center gap-2 px-3 py-1 rounded-2xl bg-black/70 text-sm text-center text-muted-foreground">
            {step === 'ask' ? question : message}
            {step === 'ask' && (
                <>
                    <button type="button" onClick={() => void yes()} className={small}>Yes</button>
                    <button type="button" onClick={() => void no()} className={small}>No</button>
                </>
            )}
            {step === 'manual' && <button type="button" onClick={() => void sendMine()} className={small}>Send it</button>}
            {step === 'end' && again && <button type="button" onClick={fix} className={small}>{message.startsWith('Fixed') ? 'Fix another part' : 'Fix the sync'}</button>}
        </div>
    );
}
