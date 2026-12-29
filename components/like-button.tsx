"use client";

import { ThumbsUp } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/account";

interface Likes { likes: number; mine: boolean }

/** Dire qu'un clip est bon, avec ou sans compte. Rien à voir avec les favoris, qu'on garde pour soi. */
export function LikeButton({ clipId }: { clipId: number }) {
    const [state, setState] = useState<Likes | null>(null);
    const [failed, setFailed] = useState(false);
    const busy = useRef(false);

    useEffect(() => {
        let here = true;
        api<Likes>(`likes/${clipId}`).then(answer => { if (here && !busy.current) setState(answer); }, () => {});
        return () => { here = false; };
    }, [clipId]);

    const toggle = async () => {
        if (busy.current) return;
        busy.current = true;
        const before = state ?? { likes: 0, mine: false };
        setFailed(false);
        // Le bouton répond tout de suite ; le vrai nombre arrive juste après.
        setState({ likes: Math.max(0, before.likes + (before.mine ? -1 : 1)), mine: !before.mine });
        try {
            setState(await api<Likes>(`likes/${clipId}`, before.mine ? 'DELETE' : 'POST'));
        } catch {
            setState(before);
            setFailed(true);
        }
        busy.current = false;
    };

    const mine = state?.mine ?? false;
    return (
        <button
            type="button"
            aria-pressed={mine}
            onClick={() => void toggle()}
            className={`btn-smooth flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-medium border touch-manipulation ${mine ? 'border-white bg-white text-black' : 'border-border bg-surface-muted text-foreground hover:border-white/35 hover:bg-white/[0.06]'}`}
        >
            <ThumbsUp size={18} aria-hidden="true" />
            {failed ? 'Try again' : 'Like'}
            {Boolean(state?.likes) && <span className="tabular-nums opacity-70">{state?.likes}</span>}
        </button>
    );
}
