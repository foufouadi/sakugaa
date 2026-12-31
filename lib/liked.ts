"use client";

/** La liste des clips aimés : dans ce navigateur, et sur le compte quand il y en a un. Leur nombre, lui, est dans lib/likes.ts. */
import { useSyncExternalStore } from "react";
import type { ClipCardData } from "@/app/type/sakugabooru";
import { api, loadAccount } from "@/lib/account";
import { LIKES_BATCH, MAX_LIKES } from "@/lib/collection-rules";
import { plainClip } from "@/lib/favorites";

const STORAGE_KEY = 'sakugaa-likes';
/** « owner » : le compte qui connaît déjà cette liste. « late » : un like a été mis sans lui depuis. */
interface Liked { owner: string | null; late: boolean; clips: ClipCardData[] }
const EMPTY: Liked = { owner: null, late: false, clips: [] };

let cache: Liked | null = null;
let syncing: Promise<void> | null = null;
const listeners = new Set<() => void>();

function read(): Liked {
    if (cache) return cache;
    try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as Partial<Liked> | null;
        cache = { owner: saved?.owner ?? null, late: saved?.late === true, clips: Array.isArray(saved?.clips) ? saved.clips.filter(clip => Number.isInteger(clip?.id)) : EMPTY.clips };
    } catch {
        cache = EMPTY;
    }
    return cache;
}

function save(liked: Liked) {
    cache = liked;
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(liked));
    } catch { /* stockage plein ou refusé : la liste vaut pour cette visite */ }
    for (const listener of listeners) listener();
}

async function sync() {
    const account = await loadAccount();
    if (!account) {
        syncing = null;
        return;
    }
    const { owner, late, clips } = read();
    // Mis avant de se connecter : ils deviennent ceux du compte, les plus anciens d'abord.
    if (clips.length && (!owner || (late && owner === account.id))) {
        for (let end = Math.min(clips.length, MAX_LIKES); end > 0; end -= LIKES_BATCH) await api('likes', 'PUT', { clips: clips.slice(Math.max(0, end - LIKES_BATCH), end) });
    }
    save({ owner: account.id, late: false, clips: (await api<{ clips: ClipCardData[] }>('likes')).clips });
}
const synced = () => syncing ??= sync().catch(() => { syncing = null; });

/** Des likes attendent un compte qui vient d'arriver : à attendre avant de demander s'il aime un clip. Sinon, rien à faire. */
export async function likedReady() {
    const { owner, late, clips } = read();
    if (clips.length && (!owner || late) && document.cookie.includes('signed_in=1')) await synced();
}

/** Un like vient d'être mis ou retiré, et le serveur l'a déjà compté. */
export function keepLiked(clip: ClipCardData, mine: boolean) {
    // Relu avant d'écrire : un autre onglet a pu changer la liste entre-temps.
    cache = null;
    const { owner, late, clips } = read();
    const others = clips.filter(({ id }) => id !== clip.id);
    save({ owner, late: late || !document.cookie.includes('signed_in=1'), clips: mine ? [plainClip(clip), ...others].slice(0, MAX_LIKES) : others });
}

/** À la déconnexion : rien ne reste sur un ordinateur partagé. */
export function forgetLiked() {
    syncing = null;
    save(EMPTY);
}

function onStorage(event: StorageEvent) {
    if (event.key !== STORAGE_KEY && event.key !== null) return;
    cache = null;
    for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
    if (!listeners.size) window.addEventListener('storage', onStorage);
    listeners.add(listener);
    void synced();
    return () => {
        listeners.delete(listener);
        if (!listeners.size) window.removeEventListener('storage', onStorage);
    };
}

/** Les derniers aimés en premier ; null tant que la page vient du serveur. */
export const useLiked = () => useSyncExternalStore<ClipCardData[] | null>(subscribe, () => read().clips, () => null);
