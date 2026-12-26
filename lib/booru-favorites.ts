"use client";

/** Favoris d'un compte Sakugabooru, recopiés ici. Rien ne repart vers Sakugabooru. */
import { useSyncExternalStore } from "react";
import type { ClipCardData } from "@/app/type/sakugabooru";
import { api } from "@/lib/account";
import { BOORU_PAGES } from "@/lib/account-rules";
import { addFavorites, savedIds } from "@/lib/favorites";

const KEY = 'sakugaa-booru';
/** Entre deux vérifications automatiques. */
const AGAIN_MS = 10 * 60_000;

/** Compte suivi. « seen » : clips déjà recopiés ; un clip retiré ici ne revient donc pas. */
export interface Followed { name: string; seen: number[]; at: number }

let cache: Followed | null | undefined;
/** « left » : clips qui n'ont pas trouvé de place dans la liste. */
export interface Added { added: number; left: number }

let checking: Promise<Added> | null = null;
const listeners = new Set<() => void>();

function read(): Followed | null {
    if (cache !== undefined) return cache;
    try {
        const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Followed | null;
        cache = saved && typeof saved.name === 'string' && Array.isArray(saved.seen) ? saved : null;
    } catch {
        cache = null;
    }
    return cache;
}

function write(next: Followed | null) {
    try {
        if (next) localStorage.setItem(KEY, JSON.stringify(next));
        else localStorage.removeItem(KEY);
    } catch { /* Stockage refusé : le compte n'est suivi que jusqu'à la fermeture. */ }
    cache = next;
    for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
}

/** undefined tant que la page vient du serveur. */
export const useFollowed = () => useSyncExternalStore<Followed | null | undefined>(subscribe, read, () => undefined);

/** Du plus récent au plus ancien ; s'arrête dès qu'une page contient un clip connu. */
export async function readBooru(name: string, known: ReadonlySet<number> = new Set(), onCount?: (count: number) => void): Promise<ClipCardData[]> {
    const found = new Map<number, ClipCardData>();
    for (let page = 1; page <= BOORU_PAGES; page++) {
        const { clips, more } = await api<{ clips: ClipCardData[]; more: boolean }>('booru-favorites', 'POST', { name, page });
        for (const clip of clips) if (!known.has(clip.id)) found.set(clip.id, clip);
        onCount?.(found.size);
        if (!more || clips.some(clip => known.has(clip.id))) break;
    }
    return [...found.values()];
}

async function addAll(clips: ClipCardData[]): Promise<Added> {
    const added = await addFavorites(clips);
    return { added, left: missingFrom(clips) };
}

/** Ajoute ces clips et suit le compte. */
export async function follow(name: string, clips: ClipCardData[]): Promise<Added> {
    const added = await addAll(clips);
    write({ name, seen: clips.map(clip => clip.id), at: Date.now() });
    return added;
}

export const unfollow = () => write(null);

async function check(): Promise<Added> {
    const followed = read();
    if (!followed || Date.now() - followed.at < AGAIN_MS) return { added: 0, left: 0 };
    const clips = await readBooru(followed.name, new Set(followed.seen));
    const added = await addAll(clips);
    // Arrêté ou changé entre-temps : on n'y revient pas.
    if (read()?.name === followed.name) write({ ...followed, seen: [...clips.map(clip => clip.id), ...followed.seen], at: Date.now() });
    return added;
}
/** Nouveaux favoris Sakugabooru, cherchés en ouvrant la page. */
export const checkBooru = () => checking ??= check().finally(() => { checking = null; });

/** Combien de ces clips manquent ici. */
export const missingFrom = (clips: ClipCardData[]) => {
    const saved = savedIds();
    return clips.filter(clip => !saved.has(clip.id)).length;
};
