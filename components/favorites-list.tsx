"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import type { ClipCardData } from "@/app/type/sakugabooru";
import { BackLink } from "@/components/back-link";
import { ClipShelf, LongGrid } from "@/components/clip-shelf";
import { COLLECTION_GRID, CollectionCard } from "@/components/collection-card";
import { CreateDialog, RenameDialog } from "@/components/collection-picker";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { quietIcon, Visibility } from "@/components/visibility";
import { useAccount } from "@/lib/account";
import { profileHref } from "@/lib/collection-rules";
import { openCollection, removeCollection, setShows, takeFromCollection, useCollections, useShows } from "@/lib/collections";
import { removeFavorites, useFavorites } from "@/lib/favorites";
import { useLiked } from "@/lib/liked";

const LIKES = '/favorites?view=likes';
const collectionHref = (id: string) => `/favorites?collection=${id}`;

/** Dit où les listes sont gardées, selon que l'on est connecté ou non. */
export function FavoritesNote() {
    const account = useAccount();
    const className = "text-base md:text-lg text-muted-foreground mt-4";
    // Place gardée pendant le chargement : la page ne saute pas.
    if (account === undefined) return <p key="loading" aria-hidden="true" className={className}>&nbsp;</p>;
    if (account) return <p key="account" className={className}>Saved to your account, on all your devices.</p>;
    return <p key="browser" className={className}>Saved in this browser. <Link href="/account" prefetch={false} className="text-foreground underline underline-offset-4">Sign in</Link> to find them on all your devices.</p>;
}

function Empty({ children, href = '/trending', label = 'See trending clips' }: { children: ReactNode; href?: string; label?: string }) {
    return (
        <div className="py-24 flex flex-col items-center gap-6 text-center">
            <p className="text-muted-foreground">{children}</p>
            <Link href={href} prefetch={false} className="btn-smooth px-6 py-3 rounded-full bg-foreground text-background text-sm font-semibold hover:bg-white">{label}</Link>
        </div>
    );
}

const Heading = ({ children, count }: { children: ReactNode; count: number }) =>
    <h2 className="text-2xl font-bold tracking-tight">{children} <span className="font-medium text-muted-foreground tabular-nums">{count}</span></h2>;

/** Les clips d'une collection, dans son ordre. */
const clipsIn = (favorites: ClipCardData[], ids: number[]) => {
    const known = new Map(favorites.map(clip => [clip.id, clip]));
    return ids.flatMap(id => known.get(id) ?? []);
};

export function FavoritesList() {
    const router = useRouter();
    const clips = useFavorites();
    const collections = useCollections();
    const shows = useShows();
    const [creating, setCreating] = useState(false);
    if (!clips || !collections) return null;
    if (!clips.length && !collections.length) return <Empty>No favorites yet. Tap the bookmark on a clip to keep it here.</Empty>;
    return (
        <>
            <section className="mb-14">
                <div className="mb-6"><Heading count={collections.length}>Collections</Heading></div>
                <div className={COLLECTION_GRID}>
                    <button type="button" onClick={() => setCreating(true)} className="btn-smooth flex aspect-[4/3] flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-white/20 text-sm font-semibold text-foreground hover:border-white/45">
                        <Plus size={26} aria-hidden="true" /> New collection
                    </button>
                    {collections.map(({ id, name, open, clips: ids }) => {
                        const inside = clipsIn(clips, ids);
                        return <CollectionCard key={id} href={collectionHref(id)} name={name} count={inside.length} cover={inside[0]} locked={!open} />;
                    })}
                </div>
            </section>
            <ClipShelf
                clips={clips}
                heading={<Heading count={clips.length}>All favorites</Heading>}
                tools={<Visibility what="all your favorites" open={shows.favorites} onChange={favorites => setShows({ favorites })} link={profileHref} here="/favorites" />}
                onRemove={removeFavorites}
            />
            {creating && <CreateDialog onClose={() => setCreating(false)} onCreated={({ id }) => router.push(collectionHref(id))} />}
        </>
    );
}

/** Une de ses collections. */
export function MyCollection({ id }: { id: string }) {
    const router = useRouter();
    const favorites = useFavorites();
    const collections = useCollections();
    const [renaming, setRenaming] = useState(false);
    const [deleting, setDeleting] = useState(false);
    if (!favorites || !collections) return null;
    const collection = collections.find(one => one.id === id);
    if (!collection) return <Empty href="/favorites" label="Back to your favorites">This collection isn&apos;t here anymore</Empty>;
    const clips = clipsIn(favorites, collection.clips);
    return (
        <>
            <BackLink href="/favorites">Favorites</BackLink>
            <h1 className="mt-5 mb-8 text-4xl md:text-6xl font-bold tracking-tight leading-[1.05] break-words">{collection.name}</h1>
            <ClipShelf
                first
                clips={clips}
                heading={<p className="text-muted-foreground">{clips.length} {clips.length === 1 ? 'clip' : 'clips'}</p>}
                tools={<>
                    <Visibility what="this collection" open={collection.open} onChange={open => openCollection(id, open)} link={name => profileHref(name, id)} here={collectionHref(id)} />
                    <button type="button" onClick={() => setRenaming(true)} aria-label="Rename" title="Rename" className={quietIcon}><Pencil size={16} aria-hidden="true" /></button>
                    <button type="button" onClick={() => setDeleting(true)} aria-label="Delete" title="Delete" className={quietIcon}><Trash2 size={16} aria-hidden="true" /></button>
                </>}
                onRemove={ids => takeFromCollection(id, ids)}
            />
            {!clips.length && <Empty href="/favorites" label="Pick from your favorites">Nothing in here yet. Hit Select in your favorites and add as many as you want.</Empty>}
            {renaming && <RenameDialog collection={collection} onClose={() => setRenaming(false)} />}
            {deleting && <ConfirmDialog title="Delete this collection?" text="The clips stay in your favorites." action="Delete" onConfirm={() => { removeCollection(id).then(() => router.push('/favorites'), () => undefined); }} onClose={() => setDeleting(false)} />}
        </>
    );
}

export function LikesList() {
    const clips = useLiked();
    const shows = useShows();
    if (!clips) return null;
    if (!clips.length) return <Empty href="/for-you" label="Start scrolling">No likes yet. In For you, tap twice on a clip you like.</Empty>;
    return (
        <>
            <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
                <Heading count={clips.length}>Your likes</Heading>
                <div className="flex flex-wrap gap-2"><Visibility what="your likes" open={shows.likes} onChange={likes => setShows({ likes })} link={profileHref} here={LIKES} /></div>
            </div>
            <LongGrid clips={clips} />
        </>
    );
}
