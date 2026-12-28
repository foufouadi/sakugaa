import type { MatchStatus, Said } from "@/components/use-match-fix";

interface MatchQuestionProps {
    status: MatchStatus;
    said: Said | null;
    /** Une vidéo et un dessin fixe : on cherche une image, pas un calage. */
    still: boolean;
    onRate: (good: boolean) => void;
    /** Ouvre l'outil qui corrige. */
    onFix: () => void;
    onRemove: () => void;
}

export const small = "btn-smooth rounded-full border border-white/15 bg-surface-muted px-3 py-1 text-xs font-semibold text-foreground hover:border-white/35 touch-manipulation";
export const line = "flex flex-wrap items-center justify-center gap-2 px-3 py-1 rounded-2xl bg-black/70 text-sm text-center text-muted-foreground";

/** Le calage peut être faux : le visiteur dit s'il est bon. Répondre « No » suffit ; le corriger lui-même est en plus. */
export function MatchQuestion({ status, said, still, onRate, onFix, onRemove }: MatchQuestionProps) {
    const asking = !said && (status === 'found' || status === 'trial');
    const text = {
        found: still ? 'Is this the right frame?' : 'Do both sides line up?',
        trial: still ? 'Picked by a visitor. Is it the right frame?' : 'Fixed by a visitor. Does it line up?',
        checked: still ? 'Wrong frame?' : 'Something off?',
        mine: still ? 'You picked this frame.' : 'You fixed this sync.',
        lost: still ? 'Know where it goes?' : 'No sure match. Line up one frame, the rest follows.',
    }[status];
    const answer = said && {
        yes: said.sent ? 'Thanks!' : 'That didn\'t go through. Please try again later.',
        no: said.sent ? 'Thanks, I\'ll take a look.' : 'That didn\'t go through. Please try again later.',
        fix: said.sent ? 'Fixed for you, thanks!' : 'Fixed for you, but it couldn\'t be sent. Please try again later.',
    }[said.what];
    return (
        <div role="status" className={line}>
            {answer ?? text}
            {asking ? (
                <>
                    <button type="button" onClick={() => onRate(true)} className={small}>Yes</button>
                    <button type="button" onClick={() => onRate(false)} className={small}>No</button>
                </>
            ) : said?.what !== 'yes' && <>
                {!said && status === 'checked' && <button type="button" onClick={() => onRate(false)} className={small}>Report it</button>}
                <button type="button" onClick={onFix} className={small}>{still ? 'Pick the frame' : said?.what === 'no' || status === 'checked' ? 'Fix it myself' : status === 'mine' ? 'Fix more' : status === 'lost' ? 'Line them up' : 'Fix the sync'}</button>
            </>}
            {status === 'mine' && <button type="button" onClick={onRemove} className={small}>Remove my fix</button>}
        </div>
    );
}
