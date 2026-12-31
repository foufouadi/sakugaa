"use client";

/** Ce que le fil « For you » retient : les clips déjà passés, ceux qu'on a aimés et ceux qui n'ont pas plu. Ça ne quitte jamais ce navigateur. */
import type { ClipCardData } from '@/app/type/sakugabooru';
import { useSyncExternalStore } from 'react';
import { KINDS, type Kind, type Named } from '@/lib/feed';

const STORAGE_KEY = 'sakugaa-feed';
/** Le choix en haut du fil. */
const KIND_KEY = 'sakugaa-feed-kind';
const MAX_SEEN = 1500;
const MAX_SKIPPED = 80;
const MAX_LIKED = 200;

export interface FeedMemory { seen: number[]; skipped: Named[]; liked: (Named & { id: number })[] }

const named = <T extends Named>(clips: T[] | undefined) =>
    (Array.isArray(clips) ? clips.filter(clip => typeof clip?.title === 'string' && typeof clip.animators === 'string') : []);

export function readFeed(): FeedMemory {
    try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<FeedMemory> | null;
        return {
            seen: Array.isArray(saved?.seen) ? saved.seen.filter(Number.isInteger) : [],
            skipped: named(saved?.skipped),
            liked: named(saved?.liked),
        };
    } catch {
        return { seen: [], skipped: [], liked: [] };
    }
}

function save(memory: FeedMemory) {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(memory));
    } catch { /* stockage plein ou refusé : ce clip pourra repasser */ }
}

/** Un like mis ou retiré, dans le fil ou sur la page du clip. */
export function noteLiked({ id, title, animators }: ClipCardData, liked: boolean) {
    const memory = readFeed();
    const others = memory.liked.filter(clip => clip.id !== id);
    save({ ...memory, liked: liked ? [{ id, title, animators }, ...others].slice(0, MAX_LIKED) : others });
}

/** « skipped » : passé tout de suite. */
export function noteSeen({ id, title, animators }: ClipCardData, skipped: boolean) {
    const memory = readFeed();
    save({
        ...memory,
        seen: [id, ...memory.seen.filter(other => other !== id)].slice(0, MAX_SEEN),
        skipped: skipped ? [{ title, animators }, ...memory.skipped].slice(0, MAX_SKIPPED) : memory.skipped,
    });
}

export function forgetFeed() {
    try {
        localStorage.removeItem(KIND_KEY);
        localStorage.removeItem(STORAGE_KEY);
    } catch { /* stockage refusé : il n'y a rien à effacer */ }
}

let kind: Kind | null = null;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
};

function readKind(): Kind {
    if (kind) return kind;
    try {
        const saved = localStorage.getItem(KIND_KEY) ?? '';
        kind = Object.hasOwn(KINDS, saved) ? saved as Kind : 'animation';
    } catch {
        kind = 'animation';
    }
    return kind;
}

export function setFeedKind(wanted: Kind) {
    kind = wanted;
    try {
        localStorage.setItem(KIND_KEY, wanted);
    } catch { /* stockage refusé : le choix vaut pour cette visite */ }
    for (const listener of listeners) listener();
}

/** null tant que la page vient du serveur. */
export const useFeedKind = () => useSyncExternalStore<Kind | null>(subscribe, readKind, () => null);
