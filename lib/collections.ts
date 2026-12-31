"use client";

/** Collections de favoris : dans ce navigateur, et recopiées sur le compte quand il y en a un. */
import { useSyncExternalStore } from "react";
import { api, loadAccount } from "@/lib/account";
import { type Collection, MAX_COLLECTIONS, newCollectionId, parseCollectionName, type Shows } from "@/lib/collection-rules";
import { favoritesReady, onForget } from "@/lib/favorites";

const STORAGE_KEY = 'sakugaa-collections';
interface Saved {
    /** Le compte qui connaît déjà ces collections. */
    owner: string | null;
    list: Collection[];
    /** Changées ou supprimées sans que le compte le sache encore. */
    late: string[];
    shows: Shows;
}
const NOTHING: Shows = { favorites: false, likes: false };
const EMPTY: Saved = { owner: null, list: [], late: [], shows: NOTHING };

let cache: Saved | null = null;
let syncing: Promise<void> | null = null;
const listeners = new Set<() => void>();

const isCollection = (value: Collection) => typeof value?.id === 'string' && typeof value.name === 'string' && Array.isArray(value.clips);

function read(): Saved {
    if (cache) return cache;
    try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as Partial<Saved> | null;
        cache = saved ? { owner: saved.owner ?? null, list: (saved.list ?? []).filter(isCollection), late: saved.late ?? [], shows: { ...NOTHING, ...saved.shows } } : EMPTY;
    } catch {
        cache = EMPTY;
    }
    return cache;
}

function save(change: Partial<Saved>) {
    cache = { ...read(), ...change };
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(cache));
    } catch { /* stockage plein ou refusé : ça vaut pour cette visite */ }
    for (const listener of listeners) listener();
}

async function sync() {
    const account = await loadAccount();
    if (!account) {
        syncing = null;
        return;
    }
    const { owner, list, late } = read();
    if (!owner || owner === account.id) {
        // Une collection ne range que des favoris : ils doivent arriver avant elle.
        await favoritesReady();
        for (const id of owner ? late : list.map(collection => collection.id).reverse()) {
            const collection = list.find(one => one.id === id);
            if (collection) await api(`collections/${id}`, 'PUT', { name: collection.name, clips: collection.clips });
            else await api(`collections/${id}`, 'DELETE');
        }
    }
    const { collections, shows } = await api<{ collections: Collection[]; shows: Shows }>('collections');
    save({ owner: account.id, list: collections, late: [], shows });
}
const synced = () => syncing ??= sync().catch(() => { syncing = null; });

/** Change une collection ici tout de suite, puis sur le compte. Si le compte refuse, tout revient comme avant. */
async function change(id: string, next: (list: Collection[]) => Collection[], send: () => Promise<unknown>) {
    if (await loadAccount()) {
        await synced();
        cache = null;
        const before = read().list;
        save({ list: next(before) });
        try {
            await send();
        } catch (error) {
            save({ list: before });
            throw error;
        }
        return;
    }
    // Relu avant d'écrire : un autre onglet a pu changer la liste entre-temps.
    cache = null;
    const { list, late } = read();
    save({ list: next(list), late: [...new Set([...late, id])] });
}

const edit = (id: string, change: (collection: Collection) => Partial<Collection>) => (list: Collection[]) => list.map(one => (one.id === id ? { ...one, ...change(one) } : one));

/** null : le nom est vide ou trop long, ou il y en a déjà trop. */
export async function createCollection(wanted: string, clips: number[] = []): Promise<Collection | null> {
    const name = parseCollectionName(wanted);
    if (!name || read().list.length >= MAX_COLLECTIONS) return null;
    const collection: Collection = { id: newCollectionId(), name, open: false, clips };
    if (clips.length) await favoritesReady();
    await change(collection.id, list => [collection, ...list], () => api(`collections/${collection.id}`, 'PUT', { name, clips }));
    return collection;
}

export async function renameCollection(id: string, wanted: string): Promise<boolean> {
    const name = parseCollectionName(wanted);
    if (!name) return false;
    await change(id, edit(id, () => ({ name })), () => api(`collections/${id}`, 'PUT', { name }));
    return true;
}

export const removeCollection = (id: string) => change(id, list => list.filter(one => one.id !== id), () => api(`collections/${id}`, 'DELETE'));

/** Seulement avec un compte : une page publique porte le nom de son auteur. */
export const openCollection = (id: string, open: boolean) => change(id, edit(id, () => ({ open })), () => api(`collections/${id}`, 'PUT', { open }));

export async function addToCollection(id: string, clips: number[]) {
    await favoritesReady();
    await change(id, edit(id, one => ({ clips: [...clips, ...one.clips.filter(clip => !clips.includes(clip))] })), () => api(`collections/${id}`, 'PUT', { add: clips }));
}

export const takeFromCollection = (id: string, clips: number[]) =>
    change(id, edit(id, one => ({ clips: one.clips.filter(clip => !clips.includes(clip)) })), () => api(`collections/${id}`, 'PUT', { remove: clips }));

export async function setShows(change: Partial<Shows>) {
    await synced();
    save({ shows: (await api<{ shows: Shows }>('collections/shows', 'PUT', change)).shows });
}

// Retiré des favoris, un clip quitte ses collections ; le compte le fait de son côté.
onForget(ids => {
    cache = null;
    const { list, owner, late } = read();
    const touched = list.filter(one => one.clips.some(clip => ids.includes(clip)));
    if (!touched.length) return;
    save({
        list: list.map(one => (touched.includes(one) ? { ...one, clips: one.clips.filter(clip => !ids.includes(clip)) } : one)),
        ...(owner && !document.cookie.includes('signed_in=1') && { late: [...new Set([...late, ...touched.map(one => one.id)])] }),
    });
});

/** À la déconnexion : rien ne reste sur un ordinateur partagé. */
export function forgetCollections() {
    syncing = null;
    cache = EMPTY;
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

/** null tant que la page vient du serveur. */
export const useCollections = () => useSyncExternalStore<Collection[] | null>(subscribe, () => read().list, () => null);
export const useShows = () => useSyncExternalStore<Shows>(subscribe, () => read().shows, () => NOTHING);
