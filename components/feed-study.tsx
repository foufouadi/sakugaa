"use client";

import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { ClipCardData, ClipVersion } from "@/app/type/sakugabooru";
import { clipLabel } from "@/components/clip-card";
import { ClipImageViewer } from "@/components/clip-image-viewer";
import { ClipPlayer, type ClipPlayerHandle } from "@/components/clip-player";
import { ClipVersions, CompareButton, CompareInvite } from "@/components/clip-versions";
import { Comments } from "@/components/comments";
import { DownloadButton } from "@/components/download-button";
import { FavoriteButton } from "@/components/favorite-button";
import { LikeButton } from "@/components/like-button";
import { Sheet } from "@/components/sheet";
import { ShareButton } from "@/components/share-button";
import { animeHref, artistHref } from "@/lib/featured-artists";
import type { ClipFacts } from "@/lib/feed";
import { useFacts } from "@/lib/feed-facts";
import { prettyTag, toTag } from "@/lib/pretty-tag";
import { bothStages, STEPS } from "@/lib/stage";

/** L'image arrêtée dans le fil : le lecteur s'ouvre dessus. */
export interface Moment { time: number; width: number; height: number; still: HTMLCanvasElement; /** Étape du plan à montrer, à la place du clip. */ stage: ClipVersion | null }

/** Où mène un tag. */
export const tagHref = ({ name, type }: ClipFacts['tags'][number]) => TAG_HREF[type]?.(name) ?? `/animations?search=${encodeURIComponent(name)}`;
const TAG_HREF: Partial<Record<ClipFacts['tags'][number]['type'], (tag: string) => string>> = { artist: artistHref, copyright: animeHref };
const MAX_TAGS = 8;
const chip = "btn-smooth inline-flex rounded-full border border-border bg-surface-muted px-3.5 py-1.5 text-sm text-foreground hover:border-white/35";

/** « Key animation », puis « Key animation 2 » s'il y en a plusieurs. */
function nameStages(versions: ClipVersion[]) {
    const counts = new Map<string, number>();
    return versions.map(version => {
        const name = version.step ? STEPS[version.step].label : version.stage ?? STEPS.finished.label;
        const count = (counts.get(name) ?? 0) + 1;
        counts.set(name, count);
        return { version, name: count > 1 ? `${name} ${count}` : name };
    });
}

/** La carte qui monte du bas : le lecteur image par image, les étapes du plan, la comparaison et les commentaires, sans changer de page. */
export function FeedStudy({ clip, moment, onClose }: { clip: ClipCardData; moment: Moment; onClose: () => void }) {
    const player = useRef<ClipPlayerHandle>(null);
    const facts = useFacts(clip.id);
    const [all, setAll] = useState(false);
    /** Une autre étape du plan, à la place du clip. */
    const [stage, setStage] = useState(moment.stage);
    const versions = facts?.versions ?? [];
    const tags = facts?.tags.filter(({ type, name }) => type !== 'artist' && name !== 'animated') ?? [];
    const shown = all || tags.length <= MAX_TAGS + 1 ? tags : tags.slice(0, MAX_TAGS);
    const artists = clip.animators.split(', ').filter(Boolean);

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
        <Sheet label={clipLabel(clip)} onClose={onClose} className="study inset-x-0 top-[4.75rem] mx-auto max-w-[1240px] lg:border-x [--screen:58dvh] lg:[--screen:calc(100dvh-17rem)]" dim>
                <div className="pb-12 lg:grid lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-8 lg:px-8">
                    <div className="min-w-0">
                        <div className="overflow-hidden border-y border-border lg:rounded-2xl lg:border-x">
                            {!stage
                                ? <ClipPlayer ref={player} primary clipId={clip.id} src={clip.videoSrc} poster={clip.frame || clip.poster} width={moment.width} height={moment.height} title={clipLabel(clip)} start={{ time: moment.time }} />
                                : stage.isVideo
                                    ? <ClipPlayer key={stage.id} primary clipId={stage.id} src={stage.videoSrc} poster={stage.frame || stage.poster} width={stage.width} height={stage.height} title={clipLabel(stage)} />
                                    : <ClipImageViewer key={stage.id} src={stage.imageSrc} fullSrc={stage.fullSrc} alt={clipLabel(stage)} width={stage.width} height={stage.height} />}
                        </div>
                        {versions.length > 1 && (
                            <div data-row role="group" aria-label="Stages of this shot" className="mt-3 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none] lg:px-0">
                                {nameStages(versions).map(({ version, name }) => (
                                    <button key={version.id} type="button" aria-pressed={version.id === (stage?.id ?? clip.id)} onClick={() => setStage(version.id === clip.id ? null : version)} className={`${chip} shrink-0 font-medium aria-pressed:border-white aria-pressed:bg-white aria-pressed:text-black`}>{name}</button>
                                ))}
                            </div>
                        )}
                    </div>
                    <div className="min-w-0 space-y-6 px-5 pt-6 lg:px-0 lg:pt-1">
                        <div>
                            <h2 className="text-xl font-bold tracking-tight text-foreground">{clip.title}</h2>
                            <p className="mt-1 text-sm text-muted-foreground">
                                {artists.length ? <>by {artists.map((name, i) => (
                                    <span key={name}>{i > 0 && ', '}<Link href={artistHref(toTag(name))} prefetch={false} className="font-semibold text-foreground underline decoration-white/30 underline-offset-4 hover:decoration-white">{name}</Link></span>
                                ))}</> : 'Unknown animator'}
                            </p>
                            {facts?.source && !/^https?:/.test(facts.source) && <p className="mt-1 text-sm text-muted-foreground">{facts.source}</p>}
                        </div>
                        {versions.length > 0 && <CompareInvite versions={versions} currentId={clip.id} />}
                        <div className="flex flex-wrap gap-2">
                            {versions.length > 1 && !bothStages(versions) && <CompareButton />}
                            <LikeButton clip={clip} />
                            <FavoriteButton clip={clip} />
                            <ShareButton clipId={stage?.id ?? clip.id} title={clipLabel(clip)} isVideo={stage?.isVideo ?? true} />
                            {facts?.fileUrl && <DownloadButton {...(stage ?? facts)} clipId={stage?.id ?? clip.id} />}
                        </div>
                        {/* La place est gardée : le reste ne bouge pas quand elles arrivent. */}
                        <div className="flex min-h-20 flex-wrap content-start gap-2">
                            {shown.map(tag => (
                                <Link key={tag.name} prefetch={false} href={tagHref(tag)} className={chip}>{prettyTag(tag.name).toLowerCase()}</Link>
                            ))}
                            {shown.length < tags.length && <button type="button" onClick={() => setAll(true)} aria-label={`Show all ${tags.length} tags`} className={chip}>+{tags.length - shown.length}</button>}
                        </div>
                        <Comments clipId={clip.id} />
                        <Link href={`/clips/${clip.id}`} className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground">Open the full page <ArrowUpRight size={16} aria-hidden="true" /></Link>
                    </div>
                </div>
                {versions.length > 1 && <ClipVersions hidden versions={versions} currentId={clip.id} />}
        </Sheet>
    );
}
