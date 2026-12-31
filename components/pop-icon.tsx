"use client";

import { Bookmark, Heart } from "lucide-react";
import { useState } from "react";

const KINDS = {
    like: { Icon: Heart, on: 'fill-[#ff2d55] text-[#ff2d55]' },
    favorite: { Icon: Bookmark, on: 'fill-amber-400 text-amber-400' },
} as const;

/** Le cœur d'un like, ou le marque-page d'un favori. Il rebondit quand on vient de l'allumer, pas en ouvrant la page. « pops » : combien de fois il a été allumé ici. */
export function PopIcon({ kind, on, pops, size }: { kind: keyof typeof KINDS; on: boolean; pops: number; size: number }) {
    const { Icon, on: color } = KINDS[kind];
    const playing = on && pops > 0;
    return (
        <span key={pops} aria-hidden="true" className="inline-flex">
            <Icon size={size} className={on ? `${color} ${playing ? 'pop' : ''}` : 'text-foreground'} />
        </span>
    );
}

/** Compte les fois où l'icône vient d'être allumée. */
export function usePops() {
    const [pops, setPops] = useState(0);
    return [pops, () => setPops(count => count + 1)] as const;
}
