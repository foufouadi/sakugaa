"use client";

/** Dire qu'un clip est bon, avec ou sans compte. Rien à voir avec les favoris, qu'on garde pour soi. */
import { useCallback, useEffect, useSyncExternalStore } from "react";
import type { ClipCardData } from "@/app/type/sakugabooru";
import { api } from "@/lib/account";
import { noteLiked } from "@/lib/feed-memory";

interface Likes { likes: number; mine: boolean; failed?: boolean }
const NONE: Likes = { likes: 0, mine: false };

/** Déjà demandés : revenir sur un clip ne redemande rien. */
const known = new Map<number, Likes>();
const busy = new Set<number>();
const listeners = new Set<() => void>();

function set(id: number, likes: Likes) {
    known.set(id, likes);
    for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
}

async function change(clip: ClipCardData, mine: boolean) {
    const { id } = clip;
    const before = known.get(id) ?? NONE;
    if (busy.has(id) || before.mine === mine) return;
    busy.add(id);
    // Le bouton répond tout de suite ; le vrai nombre arrive juste après.
    set(id, { likes: Math.max(0, before.likes + (mine ? 1 : -1)), mine });
    try {
        set(id, await api<Likes>(`likes/${id}`, mine ? 'POST' : 'DELETE'));
        noteLiked(clip, mine);
    } catch {
        set(id, { ...before, failed: true });
    }
    busy.delete(id);
}

/** « wanted » : faux tant que le clip n'est pas à l'écran, pour ne rien demander pour rien. */
export function useLike(clip: ClipCardData, wanted = true) {
    const { id } = clip;
    const state = useSyncExternalStore(subscribe, () => known.get(id) ?? NONE, () => NONE);
    useEffect(() => {
        if (!wanted || known.has(id)) return;
        api<Likes>(`likes/${id}`).then(answer => { if (!busy.has(id)) set(id, answer); }, () => {});
    }, [id, wanted]);
    const setLiked = useCallback((mine: boolean) => { void change(clip, mine); }, [clip]);
    return { ...state, setLiked };
}
