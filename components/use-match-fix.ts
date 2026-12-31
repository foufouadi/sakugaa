"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { parseRecord, recordOf, type Correction, type MatchRecord, type Rates, type WrongFrame } from "@/lib/match-record";
import { linkedFix, rateMatch, readFix, saveFix, withdrawFix, type StoredMatch } from "@/lib/match-store";
import type { Piece } from "@/lib/pieces";
import { isPending, SyncFix, type Fixed, type FixState, type ReadScene } from "@/lib/sync-fix";

/**
 * D'où vient le calage affiché. « found » : trouvé par l'analyse. « trial » : corrigé par un autre visiteur, à confirmer.
 * « checked » : confirmé. « mine » : corrigé par ce visiteur. « lost » : rien de sûr.
 */
export type MatchStatus = 'found' | 'trial' | 'checked' | 'mine' | 'lost';
/** Dernière réponse de ce visiteur ; « sent » : elle est bien partie. */
export interface Said { what: 'yes' | 'no' | 'fix'; sent: boolean }

/** Réponses données depuis l'ouverture du site : la question n'est pas reposée. */
const answered = new Set<string>();

const piecesOf = (record: MatchRecord | null | undefined): Piece[] | null => (record && 'pieces' in record ? record.pieces : null);
const isLost = (record: MatchRecord) => ('still' in record ? record.still.time === null : !record.pieces);
const isSame = (a: MatchRecord, b: MatchRecord) => JSON.stringify(a) === JSON.stringify(b);

interface MatchFixOptions {
    /** Nom de la paire ; vide : son calage ne peut pas être gardé, donc pas corrigé non plus. */
    pair: string;
    clips: [number, number];
    /** Nom du clip, pour en reparler à qui l'a signalé. */
    title: string;
    /** Trouvé par l'analyse, ou donné par le site ; null tant qu'on ne sait pas. */
    found: StoredMatch | null;
    /** Images par seconde des deux vidéos, si on les connaît. */
    fps: Rates | undefined;
    /** Lit les deux vidéos en entier, quand l'outil s'ouvre. */
    read: ReadScene;
}

/** Le calage à montrer, ce que le visiteur en dit, et sa correction s'il en fait une. */
export function useMatchFix({ pair, clips, title, found, fps, read }: MatchFixOptions) {
    /** Depuis /admin, on regarde la correction d'un visiteur : rien à demander. */
    const [reviewing] = useState(() => linkedFix() !== null);
    const stored = useMemo(() => (pair && !reviewing ? readFix(pair) : null), [pair, reviewing]);
    const [changed, setChanged] = useState<{ pair: string; correction: Correction | null } | null>(null);
    const correction = changed?.pair === pair ? changed.correction : stored;
    // Confirmée depuis par d'autres : elle est devenue le calage de tout le monde.
    const adopted = Boolean(correction && found?.checked && isSame(correction.result, found.result));
    const mine = adopted ? null : correction;
    useEffect(() => { if (adopted) saveFix(pair, null); }, [adopted, pair]);

    /** L'outil reste là après un envoi : on peut reprendre, ou revenir en arrière. */
    const toolRef = useRef<SyncFix | null>(null);
    const [fix, setFix] = useState<{ pair: string; state: FixState } | null>(null);
    const [fixingPair, setFixingPair] = useState<string | null>(null);
    const [answer, setAnswer] = useState<({ pair: string } & Said) | null>(null);
    const state = fix?.pair === pair ? fix.state : null;

    const result = mine?.result ?? found?.result ?? null;
    const pieces = state ? state.fixed.pieces : piecesOf(result);
    /** Le même calage, à l'instant : les boucles de lecture le relisent à chaque image. */
    const liveRef = useRef<Piece[] | null>(null);
    useEffect(() => { liveRef.current = toolRef.current ? toolRef.current.state.fixed.pieces : pieces; });

    const status: MatchStatus | null = !pair || reviewing || !found ? null
        : mine || state?.fixed.fixes.length ? 'mine' : isLost(found.result) ? 'lost' : found.checked || answered.has(pair) ? 'checked' : found.trial ? 'trial' : 'found';

    const say = (what: Said['what'], sending: Promise<boolean>) => {
        setAnswer({ pair, what, sent: true });
        void sending.then(sent => {
            if (sent) answered.add(pair);
            else setAnswer(last => (last?.pair === pair ? { ...last, sent } : last));
        });
    };
    /** Garde cette correction ici, et l'envoie pour les visiteurs suivants. Null : il n'en reste rien. */
    const keep = (next: Correction | null): Promise<boolean> => {
        saveFix(pair, next);
        setChanged({ pair, correction: next });
        if (next) return rateMatch(pair, clips, false, { ...next, title });
        return correction ? withdrawFix(pair, clips) : Promise.resolve(true);
    };
    const keepFixed = (fixed: Fixed) => {
        const record = fixed.fixes.length > 0 && parseRecord(recordOf(fixed.pieces, fps));
        const next = record ? { fixes: fixed.fixes, result: record } : null;
        if (next) say('fix', keep(next));
        else void keep(null);
    };

    const open = () => {
        setFixingPair(pair);
        if (toolRef.current || !found || 'still' in found.result) return;
        const start: Fixed = { fixes: mine?.fixes ?? [], pieces };
        const before = !mine && found.trial ? { fixes: [], pieces: piecesOf(found.trial.before) } : null;
        toolRef.current = new SyncFix(read, start, before, next => {
            liveRef.current = next.fixed.pieces;
            setFix({ pair, state: next });
        });
        setFix({ pair, state: toolRef.current.state });
    };
    /** Envoie le résultat que le visiteur vient de revoir ; c'est le seul endroit d'où part une correction. */
    const send = () => {
        const current = toolRef.current;
        if (current && isPending(current.state)) return;
        setFixingPair(null);
        if (!current?.state.unsent) return;
        current.sent();
        keepFixed(current.state.fixed);
    };
    const drop = useCallback(() => {
        toolRef.current?.close();
        toolRef.current = null;
        setFix(null);
    }, []);
    /** Ferme l'outil sans rien envoyer : le calage redevient celui d'avant. */
    const cancel = () => {
        setFixingPair(null);
        drop();
    };
    const remove = () => {
        drop();
        setAnswer(null);
        void keep(null);
    };
    // Fenêtre fermée, ou autre version choisie : rien ne part non plus.
    useEffect(() => drop, [pair, drop]);

    return {
        pieces, liveRef, status, reviewing, toolRef,
        still: result && 'still' in result ? result.still : null,
        fixing: fixingPair === pair && !reviewing,
        /** État de l'outil ; null tant qu'il n'a pas été ouvert. */
        state,
        said: answer?.pair === pair ? answer : null,
        /** « wrong » : image où il s'est arrêté pour dire non. */
        rate: (good: boolean, wrong?: WrongFrame | null) => say(good ? 'yes' : 'no', rateMatch(pair, clips, good, { ...(found?.trial && { trial: found.trial.id }), ...(!good && { title }), ...(wrong && { wrong }) })),
        open, send, cancel, remove,
        /** L'image choisie pour un dessin fixe. */
        keepStill: (next: Correction) => {
            setFixingPair(null);
            say('fix', keep(next));
        },
    };
}
