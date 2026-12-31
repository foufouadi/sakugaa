"use client";

import { PopIcon, usePops } from "@/components/pop-icon";
import { toggleFavorite, useIsFavorite } from "@/lib/favorites";
import type { ClipCardData } from "@/app/type/sakugabooru";

/** Marque-page posé sur une carte : toujours visible au doigt, au survol avec une souris. */
export function CardFavorite({ clip }: { clip: ClipCardData }) {
    const saved = useIsFavorite(clip.id);
    const [pops, pop] = usePops();
    return (
        <button
            type="button"
            aria-pressed={saved}
            aria-label={`Favorite: ${clip.title}`}
            title={saved ? 'Remove from favorites' : 'Add to favorites'}
            onClick={() => { if (!saved) pop(); void toggleFavorite(clip); }}
            className={`btn-smooth absolute top-2 right-2 z-30 w-11 h-11 flex items-center justify-center rounded-full bg-black/65 text-white hover:bg-black/85 touch-manipulation ${saved ? '' : '[@media(hover:hover)]:opacity-0 group-hover/card:opacity-100 focus-visible:opacity-100'}`}
        >
            <PopIcon kind="favorite" on={saved} pops={pops} size={20} />
        </button>
    );
}

export function FavoriteButton({ clip }: { clip: ClipCardData }) {
    const saved = useIsFavorite(clip.id);
    const [pops, pop] = usePops();
    return (
        <button
            type="button"
            aria-pressed={saved}
            onClick={() => { if (!saved) pop(); void toggleFavorite(clip); }}
            className="btn-smooth flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-medium border border-border bg-surface-muted text-foreground hover:border-white/35 hover:bg-white/[0.06] touch-manipulation"
        >
            <PopIcon kind="favorite" on={saved} pops={pops} size={18} />
            Favorite
        </button>
    );
}
