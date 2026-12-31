"use client";

/**
 * Liste d'où vient le visiteur, pour passer d'un clip au suivant sans y revenir à chaque fois.
 * Gardée dans l'onglet seulement, et oubliée avec lui.
 */
import { useSyncExternalStore } from "react";

export interface ClipList {
    clips: { id: number; label: string }[];
    /** Page suivante de la liste, quand il y en a une. */
    more?: string;
}

/** Place d'un clip dans sa liste. */
export interface ClipSpot {
    at: number;
    count: number;
    previous?: ClipList['clips'][number];
    next?: ClipList['clips'][number];
    more?: string;
}

const STORAGE_KEY = 'sakugaa-list';
/** De quoi retrouver la première liste après un détour par les suggestions d'un clip. */
const KEPT = 6;

const sameClips = (a: ClipList, b: ClipList) => a.clips.length === b.clips.length && a.clips.every(({ id }, i) => id === b.clips[i]!.id);

/** La plus récente d'abord. */
export const withList = (lists: ClipList[], list: ClipList): ClipList[] => [list, ...lists.filter(other => !sameClips(other, list))].slice(0, KEPT);

/** Dans la dernière liste ouverte qui contient ce clip ; null s'il n'y a rien à côté. */
export function findSpot(lists: ClipList[], id: number): ClipSpot | null {
    for (const { clips, more } of lists) {
        const at = clips.findIndex(clip => clip.id === id);
        if (at < 0) continue;
        const [previous, next] = [clips[at - 1], clips[at + 1]];
        if (!previous && !next && !more) return null;
        return { at, count: clips.length, ...(previous && { previous }), ...(next ? { next } : more && { more }) };
    }
    return null;
}

export function parseLists(text: string | null): ClipList[] {
    try {
        const saved: unknown = JSON.parse(text ?? '[]');
        return Array.isArray(saved) ? saved.filter((list): list is ClipList => Array.isArray(list?.clips) && list.clips.every((clip: unknown) => Number.isInteger((clip as { id?: unknown } | null)?.id))) : [];
    } catch {
        return [];
    }
}

const stored = () => {
    try {
        return sessionStorage.getItem(STORAGE_KEY);
    } catch {
        return null;
    }
};

export function rememberList(list: ClipList) {
    try {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(withList(parseLists(stored()), list)));
    } catch { /* stockage refusé : on revient à la liste comme avant */ }
}

const subscribe = () => () => {};
/** Texte brut : il ne change pas tant qu'aucune liste n'est ouverte. */
export const useSavedLists = () => useSyncExternalStore(subscribe, stored, () => null);
