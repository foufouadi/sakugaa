"use client";

import { useEffect, useRef, useState } from "react";
import type { Priority } from "@/components/card-grid";
import { useActiveCard } from "@/components/clip-preview";
import { ClipImage } from "@/components/clip-image";
import { CardFavorite } from "@/components/favorite-button";
import { MediaCard } from "@/components/media-card";
import { whenReady } from "@/components/wipe";
import type { ClipCardData } from "@/app/type/sakugabooru";
import { STEPS, type Step } from "@/lib/stage";

/** Temps passé sur un dessin, puis sur l'image finie avant de recommencer. */
const STAY_MS = 1500;
const LAST_MS = 2400;
/** Une image demandée pour la première fois met parfois une ou deux secondes à arriver. */
const WAIT_MS = 2500;

export interface ShotStep { step: Step; frame: string; poster: string }

/** Un plan de /making-of : au survol, ou au milieu de l'écran sur un téléphone, l'image va de l'esquisse à l'écran. */
export function ShotCard({ clip, steps, priority }: { clip: ClipCardData; steps: ShotStep[]; priority?: Priority | undefined }) {
    const ref = useRef<HTMLDivElement>(null);
    const active = useActiveCard(ref, steps.length > 1);
    /** Étape découverte ; -1 avant la première. */
    const [at, setAt] = useState(-1);
    /** Rien n'est demandé avant le premier survol. */
    const [wanted, setWanted] = useState(false);

    useEffect(() => {
        if (!active) return;
        let going = true;
        let timer: ReturnType<typeof setTimeout> | undefined;
        const go = async (index: number) => {
            await whenReady(ref.current?.children[index]?.querySelector('img'), WAIT_MS);
            if (!going) return;
            setAt(index);
            timer = setTimeout(() => void go((index + 1) % steps.length), index === steps.length - 1 ? LAST_MS : STAY_MS);
        };
        timer = setTimeout(() => {
            setWanted(true);
            setAt(-1);
            // Les images viennent d'entrer dans la page.
            timer = setTimeout(() => void go(0), 50);
        }, 0);
        return () => {
            going = false;
            clearTimeout(timer);
        };
    }, [active, steps.length]);

    return (
        <>
            <MediaCard
                href={`/clips/${clip.id}`}
                clip={{ videoSrc: '', frame: clip.frame, poster: clip.poster }}
                alt={`${clip.title}${clip.animators && ` by ${clip.animators}`}`}
                title={clip.title}
                subtitle={clip.animators || 'Unknown animator'}
                priority={priority}
                action={<CardFavorite clip={clip} />}
            >
                <div ref={ref} aria-hidden="true" className={`absolute inset-0 transition-opacity duration-300 ${active ? '' : 'opacity-0'}`}>
                    {wanted && steps.map(({ step, frame, poster }, i) => (
                        <span key={step} className="absolute inset-0 bg-black" style={{ clipPath: i <= at ? 'inset(0)' : 'inset(0 100% 0 0)', transition: i === at ? 'clip-path 700ms cubic-bezier(0.65, 0, 0.2, 1)' : 'none' }}>
                            <ClipImage frame={frame} poster={poster} alt="" priority="soon" />
                        </span>
                    ))}
                    {at >= 0 && <span key={at} className="wipe-once absolute inset-0"><span className="wipe-edge" /></span>}
                    <span className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                </div>
            </MediaCard>
            <p className="mt-3 flex flex-wrap gap-x-1.5 px-1 text-sm text-muted-foreground">
                {steps.map(({ step }, i) => (
                    <span key={step} className="whitespace-nowrap">
                        {i > 0 && <span aria-hidden="true" className="mr-1.5 opacity-50">→</span>}
                        <span className={`transition-colors duration-300 ${active && i === at ? 'text-foreground' : ''}`}>{STEPS[step].label}</span>
                    </span>
                ))}
            </p>
        </>
    );
}
