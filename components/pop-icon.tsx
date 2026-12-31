"use client";

import { Bookmark, Heart } from "lucide-react";
import { useState } from "react";

const KINDS = {
    like: { Icon: Heart, on: 'fill-rose-500 text-rose-500', ring: 'text-rose-500' },
    favorite: { Icon: Bookmark, on: 'fill-amber-400 text-amber-400', ring: 'text-amber-400' },
} as const;

/** Le cœur d'un like, ou le marque-page d'un favori. Il rebondit quand on vient de l'allumer, pas en ouvrant la page. « pops » : combien de fois il a été allumé ici. */
export function PopIcon({ kind, on, pops, size }: { kind: keyof typeof KINDS; on: boolean; pops: number; size: number }) {
    const { Icon, ...colors } = KINDS[kind];
    const playing = on && pops > 0;
    return (
        <span key={pops} aria-hidden="true" className={`relative inline-flex ${colors.ring} ${playing ? 'pop-ring' : ''}`}>
            <Icon size={size} className={on ? `${colors.on} ${playing ? 'pop' : ''}` : 'text-foreground'} />
        </span>
    );
}

/** Compte les fois où l'icône vient d'être allumée. */
export function usePops() {
    const [pops, setPops] = useState(0);
    return [pops, () => setPops(count => count + 1)] as const;
}
