"use client";

import { Check, Plus } from "lucide-react";
import { useState, type SubmitEvent } from "react";
import type { ClipCardData } from "@/app/type/sakugabooru";
import { ClipImage } from "@/components/clip-image";
import { Modal } from "@/components/modal";
import { COLLECTION_NAME_MAX, type Collection } from "@/lib/collection-rules";
import { addToCollection, createCollection, renameCollection, takeFromCollection, useCollections } from "@/lib/collections";
import { savedIds, toggleFavorite, useFavorites } from "@/lib/favorites";

const FAILED = 'That didn\'t work, try again in a moment';

/** Un nom à écrire : pour une nouvelle collection, ou pour en renommer une. */
export function NameField({ start = '', action, onSend }: { start?: string; action: string; onSend: (name: string) => Promise<boolean> }) {
    const [problem, setProblem] = useState('');
    const [busy, setBusy] = useState(false);
    const submit = async (event: SubmitEvent<HTMLFormElement>) => {
        event.preventDefault();
        const name = String(new FormData(event.currentTarget).get('name'));
        setBusy(true);
        setProblem('');
        const done = await onSend(name).catch(() => null);
        setBusy(false);
        if (!done) setProblem(done === null ? FAILED : 'Give it a name first');
    };
    return (
        <form onSubmit={submit}>
            <div className="flex gap-2">
                <input name="name" autoFocus required defaultValue={start} maxLength={COLLECTION_NAME_MAX} autoComplete="off" aria-label="Collection name" placeholder="Fights, smears, hands" className="h-11 min-w-0 flex-1 rounded-full border border-border bg-background px-5 text-base text-foreground placeholder:text-muted-foreground/60 focus:border-white/40 focus:outline-none" />
                <button type="submit" disabled={busy} className="btn-smooth h-11 rounded-full bg-foreground px-5 text-sm font-semibold text-background hover:bg-white disabled:opacity-60">{action}</button>
            </div>
            <p role="alert" className="mt-3 text-sm text-rose-400 empty:hidden">{problem}</p>
        </form>
    );
}

export function CreateDialog({ onClose, onCreated }: { onClose: () => void; onCreated?: (collection: Collection) => void }) {
    return (
        <Modal title="New collection" onClose={onClose}>
            <NameField action="Create" onSend={async name => {
                const collection = await createCollection(name);
                if (!collection) return false;
                onCreated?.(collection);
                onClose();
                return true;
            }} />
        </Modal>
    );
}

export function RenameDialog({ collection, onClose }: { collection: Collection; onClose: () => void }) {
    return (
        <Modal title="Rename" onClose={onClose}>
            <NameField start={collection.name} action="Save" onSend={async name => {
                const done = await renameCollection(collection.id, name);
                if (done) onClose();
                return done;
            }} />
        </Modal>
    );
}

/** Range un ou plusieurs clips. Toucher une collection les y met ; toucher encore les retire. */
export function CollectionPicker({ clips, onClose, onDone }: { clips: ClipCardData[]; onClose: () => void; onDone?: () => void }) {
    const collections = useCollections() ?? [];
    const favorites = useFavorites() ?? [];
    const [adding, setAdding] = useState(false);
    const [problem, setProblem] = useState('');
    const ids = clips.map(clip => clip.id);
    /** Une collection ne range que des favoris. */
    const keep = async () => { for (const clip of clips) if (!savedIds().has(clip.id)) await toggleFavorite(clip); };
    const toggle = async ({ id, clips: inside }: Collection) => {
        setProblem('');
        try {
            if (ids.every(clip => inside.includes(clip))) return await takeFromCollection(id, ids);
            await keep();
            await addToCollection(id, ids);
            onDone?.();
        } catch {
            setProblem(FAILED);
        }
    };
    return (
        <Modal title={clips.length > 1 ? `Add ${clips.length} clips to` : 'Add to a collection'} onClose={onClose}>
            {adding || !collections.length ? (
                <NameField action="Create" onSend={async name => {
                    await keep();
                    const collection = await createCollection(name, ids);
                    if (collection) {
                        setAdding(false);
                        onDone?.();
                    }
                    return Boolean(collection);
                }} />
            ) : (
                <button type="button" onClick={() => setAdding(true)} className="btn-smooth flex w-full items-center gap-4 rounded-2xl p-2 text-left font-semibold hover:bg-white/[0.06]">
                    <span className="flex h-12 w-20 items-center justify-center rounded-xl border border-dashed border-white/25"><Plus size={20} aria-hidden="true" /></span>
                    New collection
                </button>
            )}
            <ul className="mt-2 max-h-[45dvh] overflow-y-auto overscroll-contain">
                {collections.map(collection => {
                    const inside = ids.every(id => collection.clips.includes(id));
                    const cover = favorites.find(clip => clip.id === collection.clips[0]);
                    return (
                        <li key={collection.id}>
                            <button type="button" aria-pressed={inside} onClick={() => void toggle(collection)} className="btn-smooth flex w-full items-center gap-4 rounded-2xl p-2 text-left hover:bg-white/[0.06]">
                                <span className="relative h-12 w-20 shrink-0 overflow-hidden rounded-xl bg-white/5">{cover && <span className={`absolute inset-0 ${cover.explicit ? 'blur-md' : ''}`}><ClipImage frame="" poster={cover.poster} alt="" /></span>}</span>
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate font-semibold">{collection.name}</span>
                                    <span className="block text-sm text-muted-foreground">{collection.clips.length} {collection.clips.length === 1 ? 'clip' : 'clips'}</span>
                                </span>
                                <span className={`mr-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border transition-colors duration-200 ${inside ? 'border-white bg-white text-black' : 'border-white/25 text-transparent'}`}><Check size={16} strokeWidth={3} aria-hidden="true" /></span>
                            </button>
                        </li>
                    );
                })}
            </ul>
            <p role="alert" className="mt-3 text-sm text-rose-400 empty:hidden">{problem}</p>
            <button type="button" onClick={onClose} className="btn-smooth mt-5 h-11 w-full rounded-full border border-border bg-surface-muted text-sm font-semibold hover:border-white/35">Done</button>
        </Modal>
    );
}
