"use client";

import { useEffect } from "react";
import { MAX_PREPARED } from "@/lib/prepare-limit";

/** Laisse passer d'abord les images à l'écran, et ceux qui repartent aussitôt. */
const DELAY_MS = 1_000;
const asked = new Set<string>();

/** Demande au site de préparer les images du bas de la page (voir server/prepare.ts). */
export function PrepareFrames({ frames }: { frames: string[] }) {
    const list = frames.join();
    useEffect(() => {
        if (!list || process.env.NODE_ENV === 'development') return;
        const timer = setTimeout(() => {
            const missing = list.split(',').filter(frame => !asked.has(frame)).slice(0, MAX_PREPARED);
            if (!missing.length) return;
            for (const frame of missing) asked.add(frame);
            fetch('/api/prepare', { method: 'POST', body: JSON.stringify(missing), keepalive: true, priority: 'low' }).catch(() => {});
        }, DELAY_MS);
        return () => clearTimeout(timer);
    }, [list]);
    return null;
}
