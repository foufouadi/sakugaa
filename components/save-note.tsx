"use client";

import { Bookmark } from "lucide-react";
import { useEffect, useState } from "react";
import type { ClipCardData } from "@/app/type/sakugabooru";
import { onSaved } from "@/lib/favorites";

const loadPicker = () => import('@/components/collection-picker').then(module => module.CollectionPicker);
type Picker = Awaited<ReturnType<typeof loadPicker>>;
const SHOWN_MS = 4500;

/** Après un favori, sur tout le site : un mot en bas de l'écran, et de quoi le ranger tout de suite. */
export function SaveNote() {
    const [clip, setClip] = useState<ClipCardData | null>(null);
    const [Picker, setPicker] = useState<Picker | null>(null);
    const [open, setOpen] = useState(false);

    useEffect(() => onSaved(saved => {
        // Une fenêtre est ouverte : le rangement est déjà en cours.
        if (document.querySelector('dialog[open]')) return;
        setOpen(false);
        setClip(saved);
    }), []);
    useEffect(() => {
        if (!clip || open) return;
        const timer = setTimeout(() => setClip(null), SHOWN_MS);
        return () => clearTimeout(timer);
    }, [clip, open]);

    if (!clip) return null;
    if (open && Picker) return <Picker clips={[clip]} onClose={() => { setOpen(false); setClip(null); }} />;
    return (
        <div key={clip.id} role="status" className="rise fixed inset-x-0 bottom-[max(1.25rem,env(safe-area-inset-bottom))] z-[70] mx-auto flex w-[calc(100%-2.5rem)] max-w-sm items-center gap-3 rounded-full border border-white/15 bg-[#1b1b22] py-2 pr-2 pl-5 text-sm text-foreground shadow-[0_12px_40px_rgba(0,0,0,0.6)]">
            <Bookmark size={18} className="shrink-0 fill-amber-400 text-amber-400" aria-hidden="true" />
            <span className="flex-1 whitespace-nowrap font-medium">Saved to profile</span>
            <button type="button" onPointerEnter={() => void loadPicker().catch(() => {})} onClick={() => { setOpen(true); loadPicker().then(picker => setPicker(() => picker), () => setClip(null)); }} className="btn-smooth rounded-full bg-white px-4 py-2 font-semibold text-black">Add to collection</button>
        </div>
    );
}
