"use client";

import { useState } from "react";
import { ClipGrid } from "@/components/clip-card";
import type { ClipCardData } from "@/app/type/sakugabooru";

interface Choice {
    tag: string;
    name: string;
}

/**
 * Suggestions sous un clip : ses animateurs, puis son anime. On passe de l'un à l'autre sans changer
 * de page : la vidéo continue, et ça ne compte pas comme une nouvelle visite.
 */
export function MoreFrom({ clipId, tags, first }: { clipId: number; tags: Choice[]; first: ClipCardData[] }) {
    const [selected, setSelected] = useState(tags[0]!);
    /** Listes déjà reçues ; null quand la demande a échoué. */
    const [lists, setLists] = useState<Record<string, ClipCardData[] | null>>({ [tags[0]!.tag]: first });
    const clips = lists[selected.tag];

    const choose = async (choice: Choice) => {
        setSelected(choice);
        if (lists[choice.tag]) return;
        setLists(({ [choice.tag]: _failed, ...others }) => others);
        const list = await fetch(`/api/more?clip=${clipId}&artist=${encodeURIComponent(choice.tag)}`)
            .then(response => (response.ok ? response.json() as Promise<ClipCardData[]> : null))
            .catch(() => null);
        setLists(known => ({ ...known, [choice.tag]: list }));
    };

    return (
        <section>
            <h2 className="text-2xl md:text-3xl font-bold tracking-tight text-foreground mb-5">
                More from {tags.length === 1 && selected.name}
            </h2>
            {tags.length > 1 && (
                <div role="group" aria-label="Animator or anime" className="flex flex-wrap gap-2 mb-5 lg:mb-7">
                    {tags.map(choice => {
                        const on = choice.tag === selected.tag;
                        return (
                            <button key={choice.tag} type="button" aria-pressed={on} onClick={() => void choose(choice)} className={`btn-smooth text-sm px-4 py-2 rounded-full font-medium border ${on ? 'bg-white text-black border-white' : 'bg-card text-muted-foreground border-border hover:border-white/30 hover:text-foreground'}`}>
                                {choice.name}
                            </button>
                        );
                    })}
                </div>
            )}
            {clips === undefined ? (
                <p role="status" className="py-12 text-center text-muted-foreground animate-pulse">Loading…</p>
            ) : clips === null ? (
                <p role="status" className="py-12 text-center text-muted-foreground">These clips could not be loaded. Click the name again.</p>
            ) : clips.length === 0 ? (
                <p role="status" className="py-12 text-center text-muted-foreground">No other clips from {selected.name} yet.</p>
            ) : (
                <ClipGrid key={selected.tag} clips={clips} strip />
            )}
        </section>
    );
}
