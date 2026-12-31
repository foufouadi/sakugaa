"use client";

/** Combien de clips ont défilé dans For you : seulement leur nombre, jamais lesquels. Pour les statistiques. */
import { track } from "@/lib/track";

const counted = new Set<number>();
let waiting = 0;

/** Un clip arrive à l'écran. Revenir en arrière ne le recompte pas. */
export function countShown(id: number) {
    if (counted.has(id)) return;
    counted.add(id);
    waiting++;
}

/** Envoyé en une fois quand on quitte le fil, ou quand il n'est plus à l'écran. */
function sendShown() {
    if (!waiting) return;
    track('feed', `seen:${waiting}`);
    waiting = 0;
}

/** Pendant que le fil est ouvert. */
export function watchLeaving() {
    const onHide = () => { if (document.visibilityState === 'hidden') sendShown(); };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', sendShown);
    return () => {
        document.removeEventListener('visibilitychange', onHide);
        window.removeEventListener('pagehide', sendShown);
        sendShown();
    };
}

export type FeedAction = 'like' | 'favorite' | 'comments' | 'study' | 'share';
export const countAction = (action: FeedAction) => track('feed', action);
