"use client";

import { Check, FolderPlus, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import type { ClipCardData } from "@/app/type/sakugabooru";
import { CARD_GRID } from "@/components/card-grid";
import { ClipGrid } from "@/components/clip-card";
import { ClipImage } from "@/components/clip-image";
import { CollectionPicker } from "@/components/collection-picker";
import { quiet } from "@/components/visibility";
import { lighter } from "@/lib/proxy";

/** Une longue liste ne s'affiche pas d'un coup : jusqu'à 5000 vignettes. */
const STEP = 60;

/** Une grille de clips, par morceaux. */
export function LongGrid({ clips, first = false }: { clips: ClipCardData[]; first?: boolean }) {
    const [shown, setShown] = useState(STEP);
    return (
        <>
            <ClipGrid clips={clips.slice(0, shown).map(clip => ({ ...clip, poster: lighter(clip.poster), stages: [] }))} first={first} />
            <More left={clips.length - shown} onMore={() => setShown(shown + STEP)} />
        </>
    );
}

function More({ left, onMore }: { left: number; onMore: () => void }) {
    return left > 0 && (
        <div className="mt-12 flex justify-center">
            <button type="button" onClick={onMore} className="btn-smooth px-6 py-3 rounded-full bg-foreground text-background text-sm font-semibold hover:bg-white">Show more ({left})</button>
        </div>
    );
}

interface ClipShelfProps {
    clips: ClipCardData[];
    heading?: ReactNode;
    /** Les autres boutons, à côté de « Select ». */
    tools?: ReactNode;
    /** Ce que fait « Remove » sur les clips choisis. */
    onRemove: (ids: number[]) => Promise<unknown>;
    first?: boolean;
}

/** Des clips qu'on peut choisir à plusieurs, pour les ranger ou les retirer. */
export function ClipShelf({ clips, heading, tools, onRemove, first = false }: ClipShelfProps) {
    /** null : on ne choisit rien, les cartes s'ouvrent. */
    const [chosen, setChosen] = useState<ReadonlySet<number> | null>(null);
    const [shown, setShown] = useState(STEP);
    const [picking, setPicking] = useState(false);
    const [problem, setProblem] = useState(false);
    const picked = clips.filter(clip => chosen?.has(clip.id));

    const toggle = (id: number) => setChosen(before => {
        const next = new Set(before);
        if (!next.delete(id)) next.add(id);
        return next;
    });
    const remove = async () => {
        setProblem(false);
        try {
            await onRemove(picked.map(clip => clip.id));
            setChosen(null);
        } catch {
            setProblem(true);
        }
    };

    return (
        <>
            <div className="mb-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-4 empty:hidden">
                {heading}
                <div className="flex flex-wrap gap-2">
                    {tools}
                    {clips.length > 0 && <button type="button" aria-pressed={Boolean(chosen)} onClick={() => setChosen(chosen ? null : new Set())} className={quiet}>{chosen ? 'Cancel' : 'Select'}</button>}
                </div>
            </div>
            {!chosen ? <LongGrid clips={clips} first={first} /> : (
                <>
                    <ul className={`${CARD_GRID} max-sm:grid-cols-2 max-sm:gap-3 pb-24`}>
                        {clips.slice(0, shown).map(clip => {
                            const on = chosen.has(clip.id);
                            return (
                                <li key={clip.id}>
                                    <button type="button" aria-pressed={on} aria-label={clip.title} onClick={() => toggle(clip.id)} className={`relative block aspect-video w-full overflow-hidden rounded-2xl border bg-card transition-[border-color,transform] duration-200 touch-manipulation ${on ? 'scale-[0.96] border-white' : 'border-border hover:border-white/35'}`}>
                                        <span className={`absolute inset-0 ${clip.explicit ? 'blur-xl' : ''}`}><ClipImage frame={clip.frame} poster={lighter(clip.poster)} alt="" /></span>
                                        <span className={`absolute inset-0 bg-gradient-to-t from-black/80 to-transparent transition-opacity duration-200 ${on ? 'opacity-100' : 'opacity-80'}`} />
                                        <span className="absolute inset-x-3 bottom-2.5 truncate text-left text-sm font-semibold text-white">{clip.title}</span>
                                        <span className={`absolute top-2.5 right-2.5 flex h-7 w-7 items-center justify-center rounded-full border ${on ? 'border-white bg-white text-black' : 'border-white/70 bg-black/40 text-transparent'}`}><Check size={16} strokeWidth={3} aria-hidden="true" /></span>
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                    <More left={clips.length - shown} onMore={() => setShown(shown + STEP)} />
                    <div className="rise fixed inset-x-0 bottom-[max(1.25rem,env(safe-area-inset-bottom))] z-40 mx-auto flex w-[calc(100%-2.5rem)] max-w-lg items-center gap-2 rounded-full border border-white/15 bg-[#1b1b22] p-2 pl-5 text-sm shadow-[0_12px_40px_rgba(0,0,0,0.6)]">
                        <span role="status" className="min-w-0 flex-1 truncate font-medium">{problem ? 'That didn\'t work' : picked.length ? `${picked.length} picked` : 'Pick some clips'}</span>
                        <button type="button" disabled={!picked.length} onClick={() => void remove()} className="btn-smooth inline-flex items-center gap-2 rounded-full px-3 py-2 font-semibold hover:bg-white/10 disabled:opacity-40"><X size={16} aria-hidden="true" /> Remove</button>
                        <button type="button" disabled={!picked.length} onClick={() => setPicking(true)} className="btn-smooth inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 font-semibold text-black disabled:opacity-40"><FolderPlus size={16} aria-hidden="true" /> Add to</button>
                    </div>
                </>
            )}
            {picking && <CollectionPicker clips={picked} onClose={() => { setPicking(false); setChosen(null); }} />}
        </>
    );
}
