"use client";

/** Favoris gardés dans le navigateur, et recopiés sur le compte quand il y en a un. */
import { useSyncExternalStore } from "react";
import { api, loadAccount } from "@/lib/account";
import { FAVORITES_BATCH, MAX_FAVORITES } from "@/lib/account-rules";
import type { ClipCardData } from "@/app/type/sakugabooru";
import { track } from '@/lib/track';

const STORAGE_KEY = 'sakugaa-favorites';
/** Compte auquel cette liste appartient déjà ; absent, elle reste à envoyer. */
const OWNER_KEY = 'sakugaa-favorites-owner';
/** Cœurs mis ou retirés sans que ce compte le sache encore : déconnecté, ou site injoignable. */
const WAITING_KEY = 'sakugaa-favorites-waiting';
const EMPTY: ClipCardData[] = [];

let cache: ClipCardData[] | null = null;
let syncing: Promise<void> | null = null;
const listeners = new Set<() => void>();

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

/** Numéros de la liste en cours : chaque carte demande si son clip y est. */
let ids: ReadonlySet<number> = new Set();
let idsOf: ClipCardData[] | null = null;
export function savedIds(): ReadonlySet<number> {
    const clips = read();
    if (clips !== idsOf) [idsOf, ids] = [clips, new Set(clips.map(clip => clip.id))];
    return ids;
}

function notify() {
    for (const listener of listeners) listener();
}

function save(clips: ClipCardData[]) {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(clips));
        cache = clips;
    } catch {
        // Stockage plein ou interdit : le marque-page reste tel quel plutôt que de mentir.
    }
    notify();
}

/** Ajoute des clips au compte, les plus anciens d'abord, et rend toute sa liste. */
async function send(clips: ClipCardData[]): Promise<ClipCardData[]> {
    for (let end = clips.length; end > 0; end -= FAVORITES_BATCH) {
        await api('favorites', 'PUT', { clips: clips.slice(Math.max(0, end - FAVORITES_BATCH), end), quiet: true });
    }
    return (await api<{ clips: ClipCardData[] }>('favorites')).clips;
}

/** Numéro du clip, et true pour un ajout. */
function readWaiting(): Map<number, boolean> {
    try {
        return new Map(JSON.parse(localStorage.getItem(WAITING_KEY) ?? '[]') as [number, boolean][]);
    } catch {
        return new Map();
    }
}

/** À envoyer plus tard. Une liste qui n'est encore à aucun compte sera envoyée en entier : rien à noter. */
function wait(ids: Iterable<number>, added: boolean) {
    if (!localStorage.getItem(OWNER_KEY)) return;
    const waiting = readWaiting();
    for (const id of ids) waiting.set(id, added);
    try {
        localStorage.setItem(WAITING_KEY, JSON.stringify([...waiting]));
    } catch { /* stockage plein : le compte garde ce qu'il a */ }
}

async function sync() {
    const account = await loadAccount();
    if (!account) {
        syncing = null;
        return;
    }
    const owner = localStorage.getItem(OWNER_KEY);
    const waiting = readWaiting();
    // Seulement ce qui a changé depuis : renvoyer toute la liste ferait revenir les clips retirés sur un autre appareil.
    const removed = [...waiting.keys()].filter(id => !waiting.get(id));
    if (removed.length && owner === account.id) await api('favorites', 'DELETE', { ids: removed });
    save(await send(read().slice(0, MAX_FAVORITES).filter(clip => !owner || waiting.get(clip.id))));
    localStorage.setItem(OWNER_KEY, account.id);
    localStorage.removeItem(WAITING_KEY);
}
const synced = () => syncing ??= sync().catch(() => { syncing = null; });

/** Favoris modifiés dans un autre onglet. */
function onStorage(event: StorageEvent) {
    if (event.key !== STORAGE_KEY && event.key !== null) return;
    cache = null;
    notify();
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

const without = (id: number) => read().filter(clip => clip.id !== id);

export async function toggleFavorite({ id, title, animators, score, isVideo, videoSrc, frame, poster, explicit, comparable = false }: ClipCardData) {
    // Relu avant d'écrire : un autre onglet a pu changer la liste entre-temps.
    cache = null;
    const clip = { id, title, animators, score, isVideo, videoSrc, frame, poster, explicit, comparable };
    const removing = savedIds().has(id);
    const apply = (remove: boolean) => save(remove ? without(id) : [clip, ...without(id)]);
    apply(removing);
    if (!removing) track('favorite');

    if (!await loadAccount()) return wait([id], !removing);
    await synced();
    try {
        if (removing) await api(`favorites/${id}`, 'DELETE');
        else await api('favorites', 'PUT', { clips: [clip], quiet: true });
        apply(removing);
    } catch {
        // Le compte n'a pas suivi : on revient à ce qu'il contient vraiment.
        apply(!removing);
    }
}

/** Ajoute plusieurs clips d'un coup, dans la limite de la liste ; rend les numéros ajoutés. */
export async function addFavorites(clips: ClipCardData[]): Promise<number[]> {
    const account = await loadAccount();
    if (account) await synced();
    cache = null;
    const saved = read();
    const ids = savedIds();
    const fresh = clips.filter(clip => !ids.has(clip.id)).slice(0, Math.max(0, MAX_FAVORITES - saved.length));
    if (!fresh.length) return [];
    if (account) save(await send(fresh));
    else {
        save([...fresh, ...saved]);
        wait(fresh.map(clip => clip.id), true);
    }
    // Ce qui a vraiment été gardé : le stockage peut être plein.
    const now = savedIds();
    return fresh.map(clip => clip.id).filter(id => now.has(id));
}

/** Retire plusieurs clips d'un coup ; en cas d'échec, rien ne change. */
export async function removeFavorites(ids: number[]) {
    if (await loadAccount()) {
        await synced();
        await api('favorites', 'DELETE', { ids });
    } else wait(ids, false);
    cache = null;
    const gone = new Set(ids);
    save(read().filter(clip => !gone.has(clip.id)));
}

/** À la déconnexion : rien ne reste sur un ordinateur partagé. */
export function forgetFavorites() {
    localStorage.removeItem(OWNER_KEY);
    localStorage.removeItem(WAITING_KEY);
    syncing = null;
    save(EMPTY);
}

/** Derniers ajoutés en premier ; null tant que la page vient du serveur. */
export const useFavorites = () => useSyncExternalStore<ClipCardData[] | null>(subscribe, read, () => null);

export const useIsFavorite = (id: number) =>
    useSyncExternalStore(subscribe, () => savedIds().has(id), () => false);
