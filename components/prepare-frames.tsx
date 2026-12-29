"use client";

import { useEffect } from "react";
import { MAX_PREPARED } from "@/lib/prepare-limit";

/** Laisse passer d'abord les images à l'écran. */
const DELAY_MS = 1_000;
/** Gestes d'une vraie personne. Un robot caché, même avec un navigateur, n'en fait en général aucun : il ne fait rien fabriquer. */
const GESTURES = ['pointerdown', 'pointermove', 'touchstart', 'wheel', 'scroll', 'keydown'] as const;
const asked = new Set<string>();

/** Demande au site de préparer les images du bas de la page (voir server/prepare.ts), une fois que le visiteur a bougé. */
export function PrepareFrames({ frames }: { frames: string[] }) {
    const list = frames.join();
    useEffect(() => {
        if (!list || process.env.NODE_ENV === 'development') return;
        let timer: ReturnType<typeof setTimeout> | undefined;
        const stop = () => GESTURES.forEach(name => window.removeEventListener(name, onGesture));
        const send = () => {
            const missing = list.split(',').filter(frame => !asked.has(frame) && !frame.startsWith('/api/posts/')).slice(0, MAX_PREPARED);
            if (!missing.length) return;
            for (const frame of missing) asked.add(frame);
            fetch('/api/prepare', { method: 'POST', body: JSON.stringify(missing), keepalive: true, priority: 'low' }).catch(() => {});
        };
        function onGesture(event: Event) {
            // Un geste fabriqué par un programme (dispatchEvent) n'est pas « de confiance ».
            if (!event.isTrusted) return;
            stop();
            timer = setTimeout(send, DELAY_MS);
        }
        GESTURES.forEach(name => window.addEventListener(name, onGesture, { passive: true }));
        return () => {
            stop();
            clearTimeout(timer);
        };
    }, [list]);
    return null;
}
