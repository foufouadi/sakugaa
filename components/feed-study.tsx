"use client";

import { ArrowUpRight, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ClipCardData, ClipVersion } from "@/app/type/sakugabooru";
import { clipLabel } from "@/components/clip-card";
import { ClipImageViewer } from "@/components/clip-image-viewer";
import { ClipPlayer, type ClipPlayerHandle } from "@/components/clip-player";
import { ClipVersions, CompareButton, CompareInvite } from "@/components/clip-versions";
import { Comments } from "@/components/comments";
import { DownloadButton } from "@/components/download-button";
import { FavoriteButton } from "@/components/favorite-button";
import { LikeButton } from "@/components/like-button";
import { ShareButton } from "@/components/share-button";
import { animeHref, artistHref } from "@/lib/featured-artists";
import type { ClipFacts } from "@/lib/feed";
import { prettyTag, toTag } from "@/lib/pretty-tag";
import { bothStages, STEPS } from "@/lib/stage";

/** L'image arrêtée dans le fil : le lecteur s'ouvre dessus. */
export interface Moment { time: number; width: number; height: number; still: HTMLCanvasElement }

const TAG_HREF: Partial<Record<ClipFacts['tags'][number]['type'], (tag: string) => string>> = { artist: artistHref, copyright: animeHref };
const MAX_TAGS = 8;
const chip = "btn-smooth inline-flex rounded-full border border-border bg-surface-muted px-3.5 py-1.5 text-sm text-foreground hover:border-white/35";

/** Tirée plus bas que ça, ou d'un coup sec, la carte se ferme. */
const CLOSE_PX = 120;
const FLICK = 0.6;
/** Remonter la molette d'autant, une fois en haut de la carte, la ferme aussi. */
const CLOSE_WHEEL = 160;
const REST_MS = 160;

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
    const card = useRef<HTMLDivElement>(null);
    const player = useRef<ClipPlayerHandle>(null);
    const [facts, setFacts] = useState<ClipFacts | null>(null);
    const [all, setAll] = useState(false);
    /** Une autre étape du plan, à la place du clip. */
    const [stage, setStage] = useState<ClipVersion | null>(null);
    const versions = facts?.versions ?? [];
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

    const leaving = useRef(false);
    const close = useCallback(() => {
        const element = card.current;
        if (!element || leaving.current) return;
        leaving.current = true;
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return onClose();
        element.animate([{ transform: element.style.transform || 'none' }, { transform: 'translateY(100%)' }], { duration: 240, easing: 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' }).onfinish = onClose;
    }, [onClose]);

    // La carte se tire vers le bas, comme sur un téléphone ; à la molette, il suffit de remonter.
    useEffect(() => {
        const element = card.current;
        if (!element) return;
        let start: { x: number; y: number; at: number } | null = null;
        let pull = 0;
        const place = (y: number) => {
            pull = y;
            element.style.transform = y ? `translateY(${y}px)` : '';
        };
        const onStart = (event: TouchEvent) => {
            const touch = event.touches[0];
            // Une barre de temps ou une rangée à faire glisser garde son propre geste.
            const busy = (event.target as Element).closest('input, textarea, dialog, [data-row]');
            start = touch && event.touches.length === 1 && !busy && element.scrollTop <= 0 ? { x: touch.clientX, y: touch.clientY, at: event.timeStamp } : null;
        };
        const onMove = (event: TouchEvent) => {
            const touch = event.touches[0];
            if (!start || !touch) return;
            const [dx, dy] = [touch.clientX - start.x, touch.clientY - start.y];
            if (!pull && (dy <= 0 || Math.abs(dx) > dy)) {
                if (Math.hypot(dx, dy) > 8) start = null;
                return;
            }
            event.preventDefault();
            place(Math.max(0, dy));
        };
        const onEnd = (event: TouchEvent) => {
            if (!start || !pull) return;
            const speed = pull / Math.max(1, event.timeStamp - start.at);
            start = null;
            if (pull > CLOSE_PX || speed > FLICK) return close();
            element.animate([{ transform: `translateY(${pull}px)` }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
            place(0);
        };
        let last = 0;
        let climbed = 0;
        let fromTop = false;
        const onWheel = (event: WheelEvent) => {
            // Un geste commencé plus bas ne ferme pas la carte en arrivant en haut.
            if (event.timeStamp - last > REST_MS) [climbed, fromTop] = [0, element.scrollTop <= 0];
            last = event.timeStamp;
            if (!fromTop || event.deltaY >= 0 || event.ctrlKey || (event.target as Element).closest('dialog')) return;
            climbed -= event.deltaMode ? event.deltaY * 40 : event.deltaY;
            if (climbed > CLOSE_WHEEL) close();
        };
        element.addEventListener('touchstart', onStart, { passive: true });
        element.addEventListener('touchmove', onMove, { passive: false });
        element.addEventListener('touchend', onEnd);
        element.addEventListener('touchcancel', onEnd);
        element.addEventListener('wheel', onWheel, { passive: true });
        return () => {
            element.removeEventListener('touchstart', onStart);
            element.removeEventListener('touchmove', onMove);
            element.removeEventListener('touchend', onEnd);
            element.removeEventListener('touchcancel', onEnd);
            element.removeEventListener('wheel', onWheel);
        };
    }, [close]);

    return (
        <div className="absolute inset-0 z-20">
            <button type="button" tabIndex={-1} aria-label="Close" onClick={close} className="study-back absolute inset-0 bg-black/60" />
            <div ref={card} role="dialog" aria-label={clipLabel(clip)} className="study absolute inset-x-0 top-[4.75rem] bottom-0 mx-auto max-w-[1240px] overflow-y-auto overscroll-contain rounded-t-3xl border-t border-white/10 bg-card shadow-2xl [--screen:58dvh] lg:border-x lg:[--screen:calc(100dvh-17rem)]">
                <div className="sticky top-0 z-10 flex h-11 items-center justify-center bg-card">
                    <span aria-hidden="true" className="h-1 w-10 rounded-full bg-white/25" />
                    <button type="button" onClick={close} aria-label="Close" className="btn-smooth absolute right-3 flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground hover:bg-white/10 hover:text-foreground"><X size={20} aria-hidden="true" /></button>
                </div>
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
                            {shown.map(({ name, type }) => (
                                <Link key={name} prefetch={false} href={TAG_HREF[type]?.(name) ?? (`/animations?search=${encodeURIComponent(name)}`)} className={chip}>{prettyTag(name).toLowerCase()}</Link>
                            ))}
                            {shown.length < tags.length && <button type="button" onClick={() => setAll(true)} aria-label={`Show all ${tags.length} tags`} className={chip}>+{tags.length - shown.length}</button>}
                        </div>
                        <Comments clipId={clip.id} />
                        <Link href={`/clips/${clip.id}`} className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground">Open the full page <ArrowUpRight size={16} aria-hidden="true" /></Link>
                    </div>
                </div>
                {versions.length > 1 && <ClipVersions hidden versions={versions} currentId={clip.id} />}
            </div>
        </div>
    );
}
