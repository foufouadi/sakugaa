"use client";

import { useRef, useState, type ReactNode, type RefObject } from "react";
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
    onChoose: (moving: Moving) => void;
    bothBar: ReactNode;
    onStepBoth: (direction: 1 | -1, repeated: boolean) => void;
    /** Un côté a été déplacé sans l'autre. */
    changed: boolean;
    onChange: () => void;
    /** Début de la correction, puis fin : gardée ou abandonnée. */
    onFixing: (state: 'start' | 'saved' | 'cancelled') => void;
    /** Applique le calage affiché ; null si rien n'a été déplacé. Absent pour un dessin fixe. */
    applyMine?: (() => Correction | null) | undefined;
    /** Le plan affiché n'a pas de dessin ; null s'il ne resterait rien à comparer. */
    applyNone: () => Promise<Correction | null>;
}

const small = "btn-smooth rounded-full border border-white/15 bg-surface-muted px-3 py-1 text-xs font-semibold text-foreground hover:border-white/35 touch-manipulation";
const FAILED = 'That didn\'t go through. Please try again later.';
/** Réponses données depuis l'ouverture du site : la question n'est pas reposée. */
const answered = new Set<string>();

/** La recherche peut se tromper : le visiteur dit si le résultat est bon et, sinon, montre le bon dessin. */
export function MatchOpinion({ pair, clips, question, manual = false, sides, moving, onChoose, bothBar, onStepBoth, changed, onChange, onFixing, applyMine, applyNone }: MatchOpinionProps) {
    const [step, setStep] = useState<'ask' | 'manual' | 'fix' | 'end'>(() => (manual ? 'manual' : answered.has(pair) ? 'end' : 'ask'));
    const [message, setMessage] = useState(manual ? 'Lined them up yourself? Send it to me.' : '');

    const [busy, setBusy] = useState(false);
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
    const match = async () => {
        const mine = applyMine?.();
        if (!mine && manual) return setMessage('Move one video first, then send.');
        if (!manual) onFixing('saved');
        if (!mine) return allGood();
        await send(mine);
    };
    /** Finalement, tout était calé : l'avis envoyé en ouvrant la correction est repris. */
    const allGood = async () => {
        finish('Thanks!');
        const sent = refusal.current;
        refusal.current = null;
        if (!sent) return;
        await sent;
        if (!await rate(true)) setMessage(FAILED);
    };
    const send = async (mine: Correction) => {
        refusal.current = null;
        finish('Fixed for you, thanks!');
        if (!await rate(false, mine)) setMessage('Fixed for you, but it couldn\'t be sent. Please try again later.');
    };
    const none = async () => {
        setBusy(true);
        const mine = await applyNone().catch(() => null);
        setBusy(false);
        if (!mine) return setMessage('That would leave nothing to compare.');
        onFixing('saved');
        await send(mine);
    };
    const cancel = () => {
        onFixing('cancelled');
        finish('');
    };

    const guide = changed ? 'Do they match now?' : moving === 'both' ? 'Go to where it\'s off, then move one side' : 'Move this side until both match';
    if (step === 'fix') return <FixSync sides={{ left: { label: 'Animation', player: sides.left }, right: { label: 'Drawings', player: sides.right } }} moving={moving} onChoose={choice => { setMessage(''); onChoose(choice); }} bothBar={bothBar} onStepBoth={onStepBoth} changed={changed} busy={busy} onNone={() => void none()} message={message || guide} onMove={() => { setMessage(''); onChange(); }} onMatch={() => void match()} onCancel={cancel} />;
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
            {step === 'manual' && <button type="button" onClick={() => void match()} className={small}>Send it</button>}
            {step === 'end' && again && <button type="button" onClick={fix} className={small}>{message.startsWith('Fixed') ? 'Fix another part' : 'Fix the sync'}</button>}
        </div>
    );
}
