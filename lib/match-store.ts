import { knownPieces } from '@/lib/known-matches';
import { parseFixes, parseRecord, type MatchRecord, type SentFix, type WrongFrame } from '@/lib/match-record';

/** Sans réponse à temps, on fait la recherche comme avant. */
const TIMEOUT_MS = 2500;

/** Calage déjà trouvé et confirmé par d'autres visiteurs, s'il existe. */
export async function storedMatch(key: string, sources: [string, string]): Promise<MatchRecord | null> {
    if (!key) return null;
    try {
        const response = await fetch(`/api/match?pair=${key}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
        const record = response.ok && parseRecord((await response.json() as { result?: unknown }).result);
        if (record) return record;
    } catch { /* Pas de réponse : on continue sans. */ }
    const pieces = knownPieces(...sources);
    return pieces && { pieces };
}

const send = (path: string, body: unknown) =>
    fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(response => response.ok, () => false);

/** Le résultat trouvé ici servira aux visiteurs suivants, dès qu'une autre connexion aura trouvé le même. */
export function shareMatch(pair: string, clips: [number, number], result: MatchRecord) {
    if (pair) void send('/api/match', { pair, clips, result });
}

export const rateMatch = (pair: string, clips: [number, number], good: boolean, more?: { fixes: SentFix[]; result: MatchRecord } | { wrong: WrongFrame }) =>
    send('/api/match/feedback', { pair, clips, good, ...more });

const FIXES_KEY = 'sakugaa-fix:';
/** Corrections de ce visiteur pour cette paire, gardées dans son navigateur. */
export function readFixes(pair: string): SentFix[] {
    if (!pair) return [];
    try {
        return parseFixes(JSON.parse(localStorage.getItem(FIXES_KEY + pair) ?? 'null')) ?? [];
    } catch {
        return [];
    }
}
export function saveFixes(pair: string, fixes: SentFix[]) {
    try {
        if (fixes.length) localStorage.setItem(FIXES_KEY + pair, JSON.stringify(fixes));
        else localStorage.removeItem(FIXES_KEY + pair);
    } catch { /* Stockage refusé : la correction vaut pour cette fois. */ }
}
