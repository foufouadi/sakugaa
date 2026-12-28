"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import type { ClipPlayerHandle } from "@/components/clip-player";
import type { Frames } from "@/lib/frame-reader";
import type { Gray } from "@/lib/framing";
import { GUESSES } from "@/lib/guess";
import { paintGray } from "@/lib/paint-gray";

/** On attend qu'il se soit arrêté sur une image, en ms. */
const SETTLED = 200;

interface GuessesProps {
    /** Vidéo de gauche, et numéros de ses images. */
    player: RefObject<ClipPlayerHandle | null>;
    frames: () => Frames | null;
    /** Meilleurs dessins pour cette image. */
    guess: (image: number) => Promise<number[]>;
    /** Toutes les images de droite ; null tant qu'elles ne sont pas lues. */
    images: Gray[] | null;
    /** Pendant un calcul ou la lecture, les propositions restent là, sans changer. */
    off: boolean;
    onPick: (drawing: number) => void;
}

function Picture({ image }: { image: Gray }) {
    const ref = useRef<HTMLCanvasElement>(null);
    useEffect(() => { if (ref.current) paintGray(ref.current, image); }, [image]);
    return <canvas ref={ref} aria-hidden="true" className="w-full h-full object-contain" />;
}

/** Les dessins les plus probables pour l'image affichée : toucher le bon suffit à recaler. */
export function Guesses({ player, frames, guess, images, off, onPick }: GuessesProps) {
    const [found, setFound] = useState<number[]>([]);
    const latest = useRef({ frames, guess });
    useEffect(() => { latest.current = { frames, guess }; });

    useEffect(() => {
        if (off || !images) return;
        let [request, order, since, asked] = [0, -1, 0, -1];
        const watch = (now: number) => {
            request = requestAnimationFrame(watch);
            const [side, all] = [player.current, latest.current.frames()];
            if (!side || !all) return;
            const next = all.at(side.time());
            if (next !== order) [order, since] = [next, now];
            if (asked === order || now - since < SETTLED) return;
            const wanted = asked = order;
            void latest.current.guess(wanted).then(drawings => { if (wanted === asked) setFound(drawings); });
        };
        request = requestAnimationFrame(watch);
        return () => {
            cancelAnimationFrame(request);
            asked = -1;
        };
    }, [player, images, off]);

    return (
        <div role="group" aria-label="Closest drawings" className="flex w-full justify-center gap-1.5 sm:gap-2">
            {Array.from({ length: GUESSES }, (_, at) => {
                const image = images?.[found[at] ?? -1];
                const place = `aspect-video min-w-0 flex-1 max-w-28 lg:max-w-32 [@media(max-height:30rem)]:max-w-16 rounded-lg overflow-hidden bg-white/10 ${at === GUESSES - 1 ? 'max-sm:hidden' : ''}`;
                return image ? (
                    <button key={at} type="button" disabled={off} onClick={() => onPick(found[at]!)} aria-label={`Use drawing ${found[at]! + 1}`} title="This one matches"
                        className={`btn-smooth border-2 border-transparent hover:border-foreground active:border-foreground touch-manipulation disabled:opacity-40 disabled:pointer-events-none ${place}`}>
                        <Picture image={image} />
                    </button>
                ) : <div key={at} className={images && found.length ? `invisible ${place}` : `animate-pulse ${place}`} />;
            })}
        </div>
    );
}
