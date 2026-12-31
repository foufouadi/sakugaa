"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { HoldButton } from "@/components/hold-button";

const button = "btn-smooth absolute top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/65 text-white hover:bg-black/85 touch-manipulation select-none";

/** Quelques images d'un plan, à passer une par une. Ce sont des images fixes : rien à attendre, même sur un téléphone. */
export function FrameDemo({ title, poster, frames }: { title: string; poster: string; frames: { number: number; src: string }[] }) {
    const [at, setAt] = useState(Math.floor(frames.length / 2));
    /** Images qui ne sont pas venues : la miniature du clip prend leur place. */
    const [missing, setMissing] = useState<ReadonlySet<number>>(new Set());
    const pictures = frames.map(({ number, src }) => ({ number, src: missing.has(number) ? poster : src }));
    const lose = (number: number) => setMissing(before => before.has(number) ? before : new Set(before).add(number));
    const step = (by: number) => setAt(now => (now + by + frames.length) % frames.length);
    return (
        <div>
            <div className="relative aspect-video overflow-hidden rounded-2xl border border-border bg-card">
                {/* Toutes déjà là, l'une sur l'autre : passer à la suivante est immédiat. */}
                {pictures.map(({ number, src }, i) => <img key={number} src={src} onError={() => lose(number)} alt={i === at ? `${title}, frame ${number}` : ''} width={854} height={480} loading="lazy" decoding="async" className={`absolute inset-0 h-full w-full object-cover text-transparent ${i === at ? '' : 'opacity-0'}`} />)}
                <span role="status" className="absolute top-4 left-4 rounded-full bg-black/65 px-3 py-0.5 text-xs font-bold tabular-nums text-white">Frame {frames[at]?.number}</span>
                <HoldButton onStep={() => step(-1)} aria-label="Previous frame" className={`${button} left-3`}><ChevronLeft size={22} aria-hidden="true" /></HoldButton>
                <HoldButton onStep={() => step(1)} aria-label="Next frame" className={`${button} right-3`}><ChevronRight size={22} aria-hidden="true" /></HoldButton>
            </div>
            <div className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-8">
                {pictures.map(({ number, src }, i) => (
                    <button key={number} type="button" aria-label={`Frame ${number}`} aria-pressed={i === at} onClick={() => setAt(i)} className="relative aspect-video overflow-hidden rounded-lg border border-white/10 opacity-55 transition-opacity duration-200 hover:opacity-100 aria-pressed:border-white aria-pressed:opacity-100 touch-manipulation">
                        <img src={src} onError={() => lose(number)} alt="" width={854} height={480} loading="lazy" decoding="async" className="h-full w-full object-cover" />
                    </button>
                ))}
            </div>
        </div>
    );
}
