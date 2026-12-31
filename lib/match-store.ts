import { knownPieces } from '@/lib/known-matches';
import { parseFixes, parseRecord, type Correction, type MatchRecord, type WrongFrame } from '@/lib/match-record';

/** Sans réponse à temps, on fait la recherche comme avant. */
const TIMEOUT_MS = 2500;

/** Calage gardé par le site. */
export interface StoredMatch {
    result: MatchRecord;
    /** Confirmé par d'autres visiteurs, ou dans /admin : on ne demande plus s'il est bon. */
    checked: boolean;
    /** Correction d'un autre visiteur, qui attend l'avis des suivants ; « before » : le calage sans elle. */
    trial: { id: string; before: MatchRecord | null } | null;
}

/** Correction ouverte depuis /admin (« &fix= »), pour la regarder avant de l'accepter. */
export const linkedFix = () => new URLSearchParams(window.location.search).get('fix');

async function ask(query: Record<string, string>): Promise<StoredMatch | null> {
    const response = await fetch(`/api/match?${new URLSearchParams(query)}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) return null;
    const { result, checked, trial, before } = await response.json() as Record<string, unknown>;
    const record = parseRecord(result);
    return record ? { result: record, checked: checked === true, trial: typeof trial === 'string' ? { id: trial, before: parseRecord(before) ?? null } : null } : null;
}

/** Calage déjà trouvé par le premier visiteur, s'il existe. */
export async function storedMatch(pair: string, clips: [number, number], sources: [string, string]): Promise<StoredMatch | null> {
    if (!pair) return null;
    const fix = linkedFix();
    try {
        const found = (fix && await ask({ pair, fix })) || await ask({ pair, clips: clips.join('-'), trials: '1' });
        if (found) return found;
    } catch { /* Pas de réponse : on continue sans. */ }
    const pieces = knownPieces(...sources);
    return pieces && { result: { pieces }, checked: false, trial: null };
}

const send = (path: string, body: unknown) =>
    fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(response => response.ok, () => false);

/** Le résultat trouvé ici servira aux visiteurs suivants. */
export function shareMatch(pair: string, clips: [number, number], result: MatchRecord) {
    if (pair) void send('/api/match', { pair, clips, result });
}

/** Bon, ou non : « trial », la correction jugée ; sinon celle de ce visiteur. */
export const rateMatch = (pair: string, clips: [number, number], good: boolean, more?: Partial<Correction> & { trial?: string; wrong?: WrongFrame; title?: string }) =>
    send('/api/match/feedback', { pair, clips, good, ...more });
/** Ce visiteur retire sa correction. */
export const withdrawFix = (pair: string, clips: [number, number]) => send('/api/match/feedback', { pair, clips, withdraw: true });

const FIX_KEY = 'sakugaa-fix:';
/** Correction de ce visiteur pour cette paire, gardée dans son navigateur. */
export function readFix(pair: string): Correction | null {
    try {
        const kept = JSON.parse(localStorage.getItem(FIX_KEY + pair) ?? 'null') as { fixes?: unknown; result?: unknown } | null;
        const [fixes, result] = [parseFixes(kept?.fixes), parseRecord(kept?.result)];
        return fixes && result ? { fixes, result } : null;
    } catch {
        return null;
    }
}
export function saveFix(pair: string, correction: Correction | null) {
    try {
        if (correction) localStorage.setItem(FIX_KEY + pair, JSON.stringify(correction));
        else localStorage.removeItem(FIX_KEY + pair);
    } catch { /* Stockage refusé : la correction vaut pour cette fois. */ }
}
