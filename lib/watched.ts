"use client";

/** Clips regardés récemment. Ils ne quittent jamais ce navigateur, même avec un compte. */
import { useSyncExternalStore } from "react";
import type { ClipCardData } from "@/app/type/sakugabooru";
import { forgetFeed } from "@/lib/feed-memory";

const STORAGE_KEY = 'sakugaa-watched';
export const MAX_WATCHED = 120;
const EMPTY: ClipCardData[] = [];

/** Le dernier regardé en tête, une seule fois. */
export const withWatched = (clips: ClipCardData[], clip: ClipCardData): ClipCardData[] => [clip, ...clips.filter(({ id }) => id !== clip.id)].slice(0, MAX_WATCHED);

let cache: ClipCardData[] | null = null;
const listeners = new Set<() => void>();
const notify = () => { for (const listener of listeners) listener(); };

function read(): ClipCardData[] {
    if (cache) return cache;
    try {
        const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
        cache = Array.isArray(saved) ? saved.filter((clip): clip is ClipCardData => Number.isInteger(clip?.id)) : EMPTY;
    } catch {
        cache = EMPTY;
    }
    return cache;
}

export function recordWatched(clip: ClipCardData) {
    // Un autre onglet a pu en ajouter entre-temps.
    cache = null;
    const clips = withWatched(read(), clip);
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(clips));
        cache = clips;
    } catch { /* stockage plein ou refusé : la liste reste comme elle était */ }
    notify();
}

/** Et avec eux, ce que le fil « For you » en avait appris. */
export function forgetWatched() {
    forgetFeed();
    try {
        localStorage.removeItem(STORAGE_KEY);
    } catch { /* stockage refusé : il n'y a rien à effacer */ }
    cache = EMPTY;
    notify();
}

function onStorage(event: StorageEvent) {
    if (event.key !== STORAGE_KEY && event.key !== null) return;
    cache = null;
    notify();
}

function subscribe(listener: () => void) {
    if (!listeners.size) window.addEventListener('storage', onStorage);
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
        if (!listeners.size) window.removeEventListener('storage', onStorage);
    };
}

/** null tant que la page vient du serveur. */
export const useWatched = () => useSyncExternalStore<ClipCardData[] | null>(subscribe, read, () => null);
