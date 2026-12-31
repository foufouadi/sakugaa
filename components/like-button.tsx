"use client";

import type { ClipCardData } from "@/app/type/sakugabooru";
import { PopIcon, usePops } from "@/components/pop-icon";
import { useLike } from "@/lib/likes";

export function LikeButton({ clip }: { clip: ClipCardData }) {
    const { likes, mine, failed, setLiked } = useLike(clip);
    const [pops, pop] = usePops();
    return (
        <button
            type="button"
            aria-pressed={mine}
            onClick={() => { if (!mine) pop(); setLiked(!mine); }}
            className="btn-smooth flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-medium border border-border bg-surface-muted text-foreground hover:border-white/35 hover:bg-white/[0.06] touch-manipulation"
        >
            <PopIcon kind="like" on={mine} pops={pops} size={18} />
            {failed ? 'Try again' : 'Like'}
            {likes > 0 && <span className="tabular-nums opacity-70">{likes}</span>}
        </button>
    );
}
