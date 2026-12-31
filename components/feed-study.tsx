"use client";

import { ArrowLeft, Columns2, MessageCircle } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { ClipCardData } from "@/app/type/sakugabooru";
import { clipLabel } from "@/components/clip-card";
import { ClipPlayer, type ClipPlayerHandle } from "@/components/clip-player";
import { DownloadButton } from "@/components/download-button";
import { FavoriteButton } from "@/components/favorite-button";
import { LikeButton } from "@/components/like-button";
import { ShareButton } from "@/components/share-button";
import { animeHref, artistHref } from "@/lib/featured-artists";
import type { ClipFacts } from "@/lib/feed";
import { prettyTag, toTag } from "@/lib/pretty-tag";

/** L'image arrêtée dans le fil : le lecteur s'ouvre dessus. */
export interface Moment { time: number; width: number; height: number; still: HTMLCanvasElement }

const TAG_HREF: Partial<Record<ClipFacts['tags'][number]['type'], (tag: string) => string>> = { artist: artistHref, copyright: animeHref };
const MAX_TAGS = 8;
const chip = "btn-smooth inline-flex rounded-full border border-border bg-surface-muted px-3.5 py-1.5 text-sm text-foreground hover:border-white/35";

/** Le lecteur image par image et les infos du clip, ouverts dans le fil : on ne change pas de page. */
export function FeedStudy({ clip, moment, onClose }: { clip: ClipCardData; moment: Moment; onClose: () => void }) {
    const player = useRef<ClipPlayerHandle>(null);
    const [facts, setFacts] = useState<ClipFacts | null>(null);
    const [all, setAll] = useState(false);
    const tags = facts?.tags.filter(({ type, name }) => type !== 'artist' && name !== 'animated') ?? [];
    const shown = all || tags.length <= MAX_TAGS + 1 ? tags : tags.slice(0, MAX_TAGS);
    const artists = clip.animators.split(', ').filter(Boolean);

    useEffect(() => {
        const stop = new AbortController();
        fetch(`/api/feed/${clip.id}`, { signal: stop.signal }).then(response => (response.ok ? response.json() as Promise<ClipFacts> : null)).then(setFacts, () => {});
        return () => stop.abort();
    }, [clip.id]);

    // L'image du fil reste dessus le temps que le clip entier arrive à la même : rien ne clignote.
    useEffect(() => {
        const side = player.current;
        if (!side) return;
        const { still } = moment;
        side.screen.append(still);
        const show = () => still.remove();
        side.video.addEventListener('seeked', show, { once: true });
        side.video.addEventListener('playing', show, { once: true });
        return () => {
            side.video.removeEventListener('seeked', show);
            side.video.removeEventListener('playing', show);
            still.remove();
        };
    }, [moment]);

    return (
        <div className="study absolute inset-0 z-20 overflow-y-auto overscroll-contain bg-background pt-20 pb-10 [--screen:62dvh] lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-8 lg:px-10 lg:[--screen:calc(100dvh-15rem)]">
            <div className="lg:self-center">
                <button type="button" onClick={onClose} className="btn-smooth mx-5 mb-4 inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground lg:mx-0">
                    <ArrowLeft size={18} aria-hidden="true" /> Back to scrolling
                </button>
                <div className="overflow-hidden border-y border-border lg:rounded-2xl lg:border-x">
                    <ClipPlayer ref={player} primary clipId={clip.id} src={clip.videoSrc} poster={clip.frame || clip.poster} width={moment.width} height={moment.height} title={clipLabel(clip)} start={{ time: moment.time }} />
                </div>
            </div>
            <aside className="space-y-6 px-5 pt-6 lg:self-center lg:px-0 lg:pt-0">
                <div>
                    <h2 className="text-2xl font-bold tracking-tight text-foreground lg:text-3xl">{clip.title}</h2>
                    <p className="mt-1.5 text-muted-foreground">
                        {artists.length ? <>by {artists.map((name, i) => (
                            <span key={name}>{i > 0 && ', '}<Link href={artistHref(toTag(name))} prefetch={false} className="font-semibold text-foreground underline decoration-white/30 underline-offset-4 hover:decoration-white">{name}</Link></span>
                        ))}</> : 'Unknown animator'}
                    </p>
                    {facts?.source && !/^https?:/.test(facts.source) && <p className="mt-1.5 text-sm text-muted-foreground">{facts.source}</p>}
                </div>
                <div className="flex flex-wrap gap-2">
                    <LikeButton clip={clip} />
                    <FavoriteButton clip={clip} />
                    <ShareButton clipId={clip.id} title={clipLabel(clip)} isVideo />
                    {facts?.fileUrl && <DownloadButton fileUrl={facts.fileUrl} clipId={clip.id} fileSize={facts.fileSize} ext={facts.ext} />}
                </div>
                {/* La place est gardée : le reste ne bouge pas quand elles arrivent. */}
                <div className="flex min-h-20 flex-wrap content-start gap-2">
                    {shown.map(({ name, type }) => (
                        <Link key={name} prefetch={false} href={TAG_HREF[type]?.(name) ?? (`/animations?search=${encodeURIComponent(name)}`)} className={chip}>{prettyTag(name).toLowerCase()}</Link>
                    ))}
                    {shown.length < tags.length && <button type="button" onClick={() => setAll(true)} aria-label={`Show all ${tags.length} tags`} className={chip}>+{tags.length - shown.length}</button>}
                </div>
                <div className="flex flex-wrap gap-x-6 gap-y-3 border-t border-border pt-5 text-sm font-medium">
                    {facts?.comparable && <Link href={`/clips/${clip.id}?compare=1`} className="inline-flex items-center gap-2 text-foreground hover:underline"><Columns2 size={17} aria-hidden="true" /> Compare with the drawings</Link>}
                    <Link href={`/clips/${clip.id}`} className="inline-flex items-center gap-2 text-foreground hover:underline"><MessageCircle size={17} aria-hidden="true" /> Comments and more</Link>
                </div>
            </aside>
        </div>
    );
}
