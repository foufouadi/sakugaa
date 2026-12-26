"use client";

/** Favoris d'un compte Sakugabooru, recopiés ici. Rien ne repart vers Sakugabooru. */
import { useSyncExternalStore } from "react";
import type { ClipCardData } from "@/app/type/sakugabooru";
import { api } from "@/lib/account";
import { BOORU_PAGES } from "@/lib/account-rules";
import { addFavorites, removeFavorites, savedIds } from "@/lib/favorites";

const KEY = 'sakugaa-booru';
/** Entre deux vérifications automatiques. */
const AGAIN_MS = 10 * 60_000;

/** Compte suivi. « seen » : clips déjà recopiés ; un clip retiré ici ne revient donc pas. */
export interface Followed {
    name: string;
    seen: number[];
    at: number;
    /** Clips venus de l'import, sans ceux que la personne avait déjà. Absent des tout premiers imports. */
    added?: number[];
    /** Plus suivi, mais on sait encore quels clips en viennent s'il est repris. */
    stopped?: boolean;
}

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

async function addAll(clips: ClipCardData[]) {
    const ids = await addFavorites(clips);
    return { ids, added: ids.length, left: missingFrom(clips) };
}

/** Ajoute ces clips et suit le compte. */
export async function follow(name: string, clips: ClipCardData[]): Promise<Added> {
    const done = await addAll(clips);
    const before = read();
    const earlier = before?.name === name ? before.added ?? [] : [];
    write({ name, seen: clips.map(clip => clip.id), at: Date.now(), added: [...new Set([...done.ids, ...earlier])] });
    return done;
}

/** À la déconnexion : oublie tout du compte suivi. */
export const forgetBooru = () => write(null);

/** Clips de l'import encore dans la liste. « unsure » : import d'avant, on ne sait pas lesquels y étaient déjà. */
export function importedClips(followed: Followed): { ids: number[]; unsure: boolean } {
    const saved = savedIds();
    return { ids: (followed.added ?? followed.seen).filter(id => saved.has(id)), unsure: !followed.added };
}

/** Arrête de suivre le compte, en gardant ses clips ou non ; rend le nombre de clips retirés. */
export async function stopFollowing(remove: boolean): Promise<number> {
    // Une vérification en cours remettrait des clips juste après.
    await checking?.catch(() => undefined);
    const followed = read();
    if (!followed) return 0;
    if (!remove) {
        write({ ...followed, stopped: true });
        return 0;
    }
    const { ids } = importedClips(followed);
    if (ids.length) await removeFavorites(ids);
    write(null);
    return ids.length;
}

async function check(): Promise<Added> {
    const followed = read();
    if (!followed || followed.stopped || Date.now() - followed.at < AGAIN_MS) return { added: 0, left: 0 };
    const clips = await readBooru(followed.name, new Set(followed.seen));
    const done = await addAll(clips);
    // Arrêté ou changé entre-temps : on n'y revient pas.
    if (read()?.name === followed.name) {
        write({
            ...followed,
            seen: [...clips.map(clip => clip.id), ...followed.seen],
            at: Date.now(),
            ...(followed.added && { added: [...done.ids, ...followed.added] }),
        });
    }
    return done;
}
/** Nouveaux favoris Sakugabooru, cherchés en ouvrant la page. */
export const checkBooru = () => checking ??= check().finally(() => { checking = null; });

/** Combien de ces clips manquent ici. */
export const missingFrom = (clips: ClipCardData[]) => {
    const saved = savedIds();
    return clips.filter(clip => !saved.has(clip.id)).length;
};
