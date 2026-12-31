"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { ClipCardData } from "@/app/type/sakugabooru";
import { Avatar } from "@/components/avatar";
import { BackLink } from "@/components/back-link";
import { LongGrid } from "@/components/clip-shelf";
import { COLLECTION_GRID, CollectionCard } from "@/components/collection-card";
import { api, errorCode, useAccount } from "@/lib/account";
import { profileHref } from "@/lib/collection-rules";

interface Person { name: string; avatar: string | null }
interface Profile extends Person {
    collections: { id: string; name: string; count: number; cover: ClipCardData | null }[];
    /** null : gardé privé. */
    favorites: ClipCardData[] | null;
    likes: ClipCardData[] | null;
}
interface Shared extends Person { collection: string; clips: ClipCardData[] }

function usePublic<T>(path: string) {
    const [state, setState] = useState<{ data?: T; problem?: string }>({});
    useEffect(() => {
        let gone = false;
        api<T>(path).then(data => { if (!gone) setState({ data }); }, error => { if (!gone) setState({ problem: errorCode(error) }); });
        return () => { gone = true; };
    }, [path]);
    return state;
}

const Problem = ({ code }: { code: string }) => (
    <p role="status" className="py-24 text-center text-muted-foreground">{code === 'missing' ? 'This page doesn\'t exist, or it\'s private' : 'This didn\'t load, please try again in a moment'}</p>
);
const report = "text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline";

/** Ce qu'un membre montre aux autres. */
export function PublicProfile({ name }: { name: string }) {
    const { data, problem } = usePublic<Profile>(`people/${name}`);
    const account = useAccount();
    const [wanted, setWanted] = useState('');
    if (problem) return <Problem code={problem} />;
    if (!data) return null;
    const tabs = [
        ...(data.collections.length ? [{ label: 'Collections', count: data.collections.length }] : []),
        ...(data.favorites ? [{ label: 'Favorites', count: data.favorites.length }] : []),
        ...(data.likes ? [{ label: 'Likes', count: data.likes.length }] : []),
    ];
    const tab = tabs.some(({ label }) => label === wanted) ? wanted : tabs[0]?.label;
    const own = account?.name === data.name;
    return (
        <>
            <div className="mb-10 flex items-center gap-5 md:gap-7">
                <Avatar avatar={data.avatar} name={data.name} className="h-20 w-20 text-3xl md:h-28 md:w-28 md:text-4xl" />
                <div className="min-w-0">
                    <h1 className="truncate text-3xl md:text-5xl font-bold tracking-tight">{data.name}</h1>
                    {own ? <Link href="/favorites" prefetch={false} className="mt-2 inline-block text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">Choose what people see here</Link> : <Link href="/contact" prefetch={false} className={`mt-2 inline-block ${report}`}>Report</Link>}
                </div>
            </div>
            {!tab && <p className="py-20 text-center text-muted-foreground">Nothing public here yet</p>}
            {tabs.length > 0 && (
                <div role="group" aria-label="What to show" className="mb-8 flex gap-7 border-b border-border">
                    {tabs.map(({ label, count }) => (
                        <button key={label} type="button" aria-pressed={tab === label} onClick={() => setWanted(label)} className="-mb-px border-b-2 border-transparent pb-3 font-semibold text-muted-foreground transition-colors duration-200 hover:text-foreground aria-pressed:border-white aria-pressed:text-foreground">
                            {label} <span className="tabular-nums opacity-60">{count}</span>
                        </button>
                    ))}
                </div>
            )}
            {tab === 'Collections' && <div className={COLLECTION_GRID}>{data.collections.map(({ id, ...collection }) => <CollectionCard key={id} href={profileHref(data.name, id)} {...collection} locked={false} />)}</div>}
            {tab === 'Favorites' && <LongGrid key="favorites" clips={data.favorites ?? []} />}
            {tab === 'Likes' && <LongGrid key="likes" clips={data.likes ?? []} />}
        </>
    );
}

export function PublicCollection({ name, id }: { name: string; id: string }) {
    const { data, problem } = usePublic<Shared>(`people/${name}/${id}`);
    if (problem) return <Problem code={problem} />;
    if (!data) return null;
    return (
        <>
            <BackLink href={profileHref(data.name)}>{data.name}</BackLink>
            <h1 className="mt-5 text-4xl md:text-6xl font-bold tracking-tight leading-[1.05] break-words">{data.collection}</h1>
            <div className="mt-5 mb-10 flex flex-wrap items-center gap-x-3 gap-y-2 text-muted-foreground">
                <Avatar avatar={data.avatar} name={data.name} className="h-8 w-8 text-xs" />
                <Link href={profileHref(data.name)} prefetch={false} className="font-semibold text-foreground hover:underline underline-offset-4">{data.name}</Link>
                <span>{data.clips.length} {data.clips.length === 1 ? 'clip' : 'clips'}</span>
                <Link href="/contact" prefetch={false} className={report}>Report</Link>
            </div>
            {data.clips.length ? <LongGrid clips={data.clips} first /> : <p className="py-20 text-center text-muted-foreground">Nothing in here yet</p>}
        </>
    );
}
