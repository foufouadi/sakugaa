"use client";

import { useSyncExternalStore } from "react";

/** Panneau « Who animated this part? », sous la vidéo, ouvert depuis les étiquettes plus bas dans la page. */
export interface PartPanel {
    /** Clip pour lequel il est ouvert ; null quand il est fermé. */
    clip: number | null;
    /** Animateur choisi, et ceux que le visiteur vient d'ajouter en étiquette. */
    artist: string;
    extra: string[];
}

const CLOSED: PartPanel = { clip: null, artist: '', extra: [] };
let panel = CLOSED;
const listeners = new Set<() => void>();
const change = (next: PartPanel) => {
    panel = next;
    for (const listener of listeners) listener();
};

export const openParts = (clip: number, artist = '') => change({ clip, artist, extra: artist ? [artist] : [] });
export const closeParts = () => change(CLOSED);

const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
};
export const usePartPanel = () => useSyncExternalStore(subscribe, () => panel, () => CLOSED);
