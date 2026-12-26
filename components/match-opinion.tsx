"use client";

import { useState, type RefObject } from "react";
import type { ClipPlayerHandle } from "@/components/clip-player";
import { FixSync } from "@/components/fix-sync";
import type { MatchRecord, SentFix } from "@/lib/match-record";
import { rateMatch } from "@/lib/match-store";

export interface Correction { fixes: SentFix[]; result: MatchRecord }

interface MatchOpinionProps {
    pair: string;
    clips: [number, number];
    question: string;
    /** Aucun calage sûr : chaque vidéo a ses commandes, et on propose d'envoyer le sien. */
    manual?: boolean;
    /** Les deux côtés, et celui que l'on déplace pour corriger. */
    sides: { left: RefObject<ClipPlayerHandle | null>; right: RefObject<ClipPlayerHandle | null> };
    moving: 'left' | 'right';
    onChoose: (side: 'left' | 'right') => void;
    /** Début de la correction, puis fin : gardée ou abandonnée. */
    onFixing: (state: 'start' | 'saved' | 'cancelled') => void;
    /** Applique le calage affiché ; null si rien n'a été déplacé. Absent pour un dessin fixe. */
    applyMine?: (() => Correction | null) | undefined;
    /** Le plan affiché n'a pas de dessin ; null s'il ne resterait rien à comparer. */
    applyNone: () => Promise<Correction | null>;
}

const small = "btn-smooth rounded-full border border-white/15 bg-surface-muted px-3 py-1 text-xs font-semibold text-foreground hover:border-white/35 touch-manipulation";
const FAILED = 'That didn\'t go through. Please try again later.';
const FIND = 'Move one side until both match';
/** Réponses données depuis l'ouverture du site : la question n'est pas reposée. */
const answered = new Set<string>();

/** La recherche peut se tromper : le visiteur dit si le résultat est bon et, sinon, montre le bon dessin. */
export function MatchOpinion({ pair, clips, question, manual = false, sides, moving, onChoose, onFixing, applyMine, applyNone }: MatchOpinionProps) {
    const [step, setStep] = useState<'ask' | 'manual' | 'fix' | 'end'>(() => (manual ? 'manual' : answered.has(pair) ? 'end' : 'ask'));
    const [message, setMessage] = useState(manual ? 'Lined them up yourself? Send it to me.' : '');

    const [busy, setBusy] = useState(false);

    const rate = async (good: boolean, mine?: Correction) => {
        const sent = await rateMatch(pair, clips, good, mine);
        if (sent) answered.add(pair);
        return sent;
    };
    const finish = (text: string) => { setMessage(text); setStep('end'); };
    const fix = () => {
        setMessage(FIND);
        setStep('fix');
        onFixing('start');
    };
    const yes = async () => finish(await rate(true) ? 'Thanks!' : FAILED);
    const no = async () => {
        // L'avis part tout de suite : corriger ensuite reste facultatif.
        const sending = rate(false);
        if (applyMine) return fix();
        finish(await sending ? 'Thanks, I\'ll take a look.' : FAILED);
    };
    const match = async () => {
        const mine = applyMine?.();
        if (!mine) return setMessage(manual ? 'Move one video first, then send.' : 'Nothing has changed yet. Move one side first.');
        if (!manual) onFixing('saved');
        await send(mine);
    };
    const send = async (mine: Correction) => {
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

    if (step === 'fix') return <FixSync sides={{ left: { label: 'Animation', player: sides.left }, right: { label: 'Drawings', player: sides.right } }} moving={moving} onChoose={onChoose} busy={busy} onNone={() => void none()} message={message} onMove={() => setMessage(FIND)} onMatch={() => void match()} onCancel={cancel} />;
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
