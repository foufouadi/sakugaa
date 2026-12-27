import type { MatchStatus, Said } from "@/components/use-match-fix";

interface MatchQuestionProps {
    status: MatchStatus;
    said: Said | null;
    /** Le reste du plan corrigé n'est pas encore prêt. */
    busy: boolean;
    /** Une vidéo et un dessin fixe : on cherche une image, pas un calage. */
    still: boolean;
    onRate: (good: boolean) => void;
    /** Ouvre l'outil qui corrige. */
    onFix: () => void;
    onRemove: () => void;
}

export const small = "btn-smooth rounded-full border border-white/15 bg-surface-muted px-3 py-1 text-xs font-semibold text-foreground hover:border-white/35 touch-manipulation";
export const line = "flex flex-wrap items-center justify-center gap-2 px-3 py-1 rounded-2xl bg-black/70 text-sm text-center text-muted-foreground";

/** Le calage peut être faux : le visiteur dit s'il est bon et, sinon, le corrige. */
export function MatchQuestion({ status, said, busy, still, onRate, onFix, onRemove }: MatchQuestionProps) {
    const asking = !said && (status === 'found' || status === 'trial');
    const text = {
        found: still ? 'Is this the right frame?' : 'Do both sides line up?',
        trial: still ? 'Another visitor picked this frame. Is it the right one?' : 'Another visitor fixed this sync. Do both sides line up?',
        checked: still ? 'Wrong frame?' : 'Something off?',
        mine: still ? 'You picked this frame.' : 'You fixed this sync.',
        lost: still ? 'Know where it goes?' : 'No sure match. Show one frame and its drawing, and the rest follows.',
    }[status];
    const answer = said && {
        yes: said.sent ? 'Thanks!' : 'That didn\'t go through. Please try again later.',
        no: said.sent ? 'Thanks, I\'ll take a look.' : 'That didn\'t go through. Please try again later.',
        fix: said.sent ? 'Fixed for you, thanks!' : 'Fixed for you, but it couldn\'t be sent. Please try again later.',
    }[said.what];
    return (
        <div role="status" className={line}>
            {busy ? 'Lining up the rest of the shot…' : answer ?? text}
            {asking ? (
                <>
                    <button type="button" onClick={() => onRate(true)} className={small}>Yes</button>
                    <button type="button" onClick={() => { onRate(false); onFix(); }} className={small}>No</button>
                </>
            ) : said?.what !== 'yes' && (
                <button type="button" onClick={onFix} className={small}>{still ? 'Pick the frame' : status === 'mine' ? 'Fix more' : status === 'lost' ? 'Line them up' : 'Fix the sync'}</button>
            )}
            {status === 'mine' && <button type="button" onClick={onRemove} className={small}>Remove my fix</button>}
        </div>
    );
}
