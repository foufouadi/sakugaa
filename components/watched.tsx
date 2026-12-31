"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { ClipGrid } from "@/components/clip-card";
import type { ClipCardData } from "@/app/type/sakugabooru";
import { lighter } from "@/lib/proxy";
import { forgetWatched, recordWatched, useWatched } from "@/lib/watched";

/** Ouvert par erreur, ou passé en vitesse : il ne compte pas comme regardé. */
const WATCHED_MS = 3000;

/** Sur la page d'un clip : le retient après quelques secondes à l'écran. */
export function RecordWatched({ clip }: { clip: ClipCardData }) {
    const latest = useRef(clip);
    useEffect(() => { latest.current = clip; });
    useEffect(() => {
        let left = WATCHED_MS;
        const timer = setInterval(() => {
            if (document.visibilityState === 'hidden' || (left -= 500) > 0) return;
            clearInterval(timer);
            recordWatched(latest.current);
        }, 500);
        return () => clearInterval(timer);
    }, [clip.id]);
    return null;
}

export function WatchedList() {
    const clips = useWatched();
    if (!clips) return null;
    if (!clips.length) {
        return (
            <div className="py-24 flex flex-col items-center gap-6 text-center">
                <p className="text-muted-foreground">Nothing here yet. The clips you watch will show up here.</p>
                <Link href="/trending" prefetch={false} className="btn-smooth px-6 py-3 rounded-full bg-foreground text-background text-sm font-semibold hover:bg-white">
                    See trending clips
                </Link>
            </div>
        );
    }
    return (
        <>
            <ClipGrid clips={clips.map(clip => ({ ...clip, poster: lighter(clip.poster), stages: [] }))} first />
            <div className="mt-12 flex justify-center">
                <button type="button" onClick={forgetWatched} className="btn-smooth px-6 py-3 rounded-full border border-border bg-surface-muted text-sm font-medium text-foreground hover:border-white/35">Clear this list</button>
            </div>
        </>
    );
}
