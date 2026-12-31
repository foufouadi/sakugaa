"use client";

/** Ce que le fil « For you » retient : les clips déjà passés, et ceux qui n'ont pas plu. Ça ne quitte jamais ce navigateur. */
import type { ClipCardData } from '@/app/type/sakugabooru';
import type { Named } from '@/lib/feed';

const STORAGE_KEY = 'sakugaa-feed';
const MAX_SEEN = 1500;
const MAX_SKIPPED = 80;

export interface FeedMemory { seen: number[]; skipped: Named[] }

export function readFeed(): FeedMemory {
    try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<FeedMemory> | null;
        return {
            seen: Array.isArray(saved?.seen) ? saved.seen.filter(Number.isInteger) : [],
            skipped: Array.isArray(saved?.skipped) ? saved.skipped.filter(clip => typeof clip?.title === 'string' && typeof clip.animators === 'string') : [],
        };
    } catch {
        return { seen: [], skipped: [] };
    }
}

/** « skipped » : passé tout de suite. */
export function noteSeen({ id, title, animators }: ClipCardData, skipped: boolean) {
    const memory = readFeed();
    const next: FeedMemory = {
        seen: [id, ...memory.seen.filter(other => other !== id)].slice(0, MAX_SEEN),
        skipped: skipped ? [{ title, animators }, ...memory.skipped].slice(0, MAX_SKIPPED) : memory.skipped,
    };
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch { /* stockage plein ou refusé : ce clip pourra repasser */ }
}

export function forgetFeed() {
    try {
        localStorage.removeItem(STORAGE_KEY);
    } catch { /* stockage refusé : il n'y a rien à effacer */ }
}
