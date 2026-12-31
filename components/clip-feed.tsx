"use client";

import { Check, ChevronDown, ChevronUp, Heart, Play, Repeat, Share2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import type { ClipCardData } from "@/app/type/sakugabooru";
import { clipLabel } from "@/components/clip-card";
import { ClipImage } from "@/components/clip-image";
import { PopIcon, usePops } from "@/components/pop-icon";
import { useShareLink } from "@/components/share-button";
import { SilentVideo } from "@/components/silent-video";
import { RecordWatched } from "@/components/watched";
import { toggleFavorite, useFavorites, useIsFavorite } from "@/lib/favorites";
import { artistHref } from "@/lib/featured-artists";
import { Feed, readTaste } from "@/lib/feed";
import { noteSeen, readFeed } from "@/lib/feed-memory";
import { useLike } from "@/lib/likes";
import { loadLight } from "@/lib/light-video";
import { pageKey } from "@/lib/page-key";
import { toTag } from "@/lib/pretty-tag";
import { savesData } from "@/lib/save-data";
import { useWatched } from "@/lib/watched";

/** Clips prêts après celui à l'écran. */
const AHEAD = 3;
/** Un clip très court passe plusieurs fois avant de laisser la place. */
const MIN_SECONDS = 6;
/** Quitté plus vite que ça, il n'a pas plu. */
const SKIPPED_MS = 2000;
/** À partir de cette largeur à l'écran, le petit extrait serait flou. */
const LARGE_PIXELS = 640;
/** Deux touchers plus rapprochés que ça : c'est un like, pas une pause. */
const DOUBLE_TAP_MS = 280;

/** Gardé tant que l'onglet est ouvert : après avoir ouvert un clip, « retour » ramène au même endroit. */
const feed = new Feed(async (source, page) => {
    const response = await fetch(`/api/feed?from=${encodeURIComponent(source)}&page=${page}`);
    // Un nom que Sakugabooru ne connaît pas : rien à montrer, mais rien de cassé.
    if (response.status === 404) return [];
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json() as Promise<ClipCardData[]>;
});

interface FeedVideoProps {
    clip: ClipCardData;
    active: boolean;
    paused: boolean;
    /** Le clip est fini, et peut laisser la place. */
    onEnd: () => boolean;
}

/** Démarre sur l'extrait léger, puis continue avec le clip d'origine si on reste. */
function FeedVideo({ clip, active, paused, onEnd }: FeedVideoProps) {
    const ref = useRef<HTMLVideoElement>(null);
    const boxRef = useRef<HTMLDivElement>(null);
    const [ratio, setRatio] = useState(16 / 9);
    const latest = useRef({ playing: active && !paused, onEnd });
    useEffect(() => { latest.current = { playing: active && !paused, onEnd }; });

    useEffect(() => {
        const video = ref.current;
        if (!video) return;
        const measure = () => { if (video.videoWidth) setRatio(video.videoWidth / video.videoHeight); };
        // Lecture refusée (économie d'énergie) : la première image reste affichée, et toucher l'écran relance.
        const play = () => { if (latest.current.playing) video.play().catch(() => {}); };
        let watched = 0;
        const ended = (current: HTMLVideoElement) => {
            watched += current.duration || 0;
            if (watched >= MIN_SECONDS && latest.current.onEnd()) return;
            current.currentTime = 0;
            if (latest.current.playing) current.play().catch(() => {});
        };
        video.addEventListener('loadedmetadata', measure);
        const stop = loadLight(video, { src: clip.videoSrc, width: video.clientWidth >= LARGE_PIXELS ? 1280 : 854, whole: !savesData(), ended, play });
        play();
        return () => {
            video.removeEventListener('loadedmetadata', measure);
            stop();
        };
    }, [clip.videoSrc]);

    useEffect(() => {
        // La suite du clip, quand elle a commencé, est posée après l'extrait.
        const videos = boxRef.current?.querySelectorAll('video');
        const current = videos?.[videos.length - 1];
        if (!current) return;
        if (active && !paused) current.play().catch(() => {});
        else current.pause();
    }, [active, paused]);

    return (
        <div ref={boxRef} className="relative overflow-hidden" style={{ aspectRatio: ratio, width: `min(100%, calc(100dvh * ${ratio}))` }}>
            <ClipImage frame={clip.frame} poster={clip.poster} alt={clipLabel(clip)} priority={active ? 'first' : 'soon'} />
            <SilentVideo ref={ref} />
        </div>
    );
}

const round = "btn-smooth flex h-12 w-12 items-center justify-center rounded-full border border-white/15 bg-black/65 text-white hover:bg-black/85 touch-manipulation";

function Action({ label, pressed, onClick, children }: { label: string; pressed?: boolean; onClick: () => void; children: ReactNode }) {
    return <button type="button" aria-label={label} title={label} aria-pressed={pressed} onClick={onClick} className={round}>{children}</button>;
}

interface FeedClipProps {
    clip: ClipCardData;
    /** 0 : à l'écran ; 1 : le suivant. */
    distance: number;
    loop: boolean;
    onLoop: () => void;
    onEnd: () => void;
}

function FeedClip({ clip, distance, loop, onLoop, onEnd }: FeedClipProps) {
    const active = distance === 0;
    const [paused, setPaused] = useState(false);
    const [wasActive, setWasActive] = useState(active);
    if (wasActive !== active) {
        setWasActive(active);
        setPaused(false);
    }
    const saved = useIsFavorite(clip.id);
    const { likes, mine, setLiked } = useLike(clip, active);
    const [likePops, popLike] = usePops();
    const [savePops, popSave] = usePops();
    const [hearts, setHearts] = useState<{ id: number; x: number; y: number; tilt: number }[]>([]);
    const tap = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    useEffect(() => () => clearTimeout(tap.current), []);

    /** Un toucher met en pause, deux de suite aiment le clip. Toucher encore refait un cœur, sans jamais retirer le like. */
    const onTap = (event: MouseEvent<HTMLButtonElement>) => {
        const toggle = () => { tap.current = undefined; setPaused(value => !value); };
        // Au clavier, il n'y a rien à attendre.
        if (!event.detail) return toggle();
        if (!tap.current && !hearts.length) {
            tap.current = setTimeout(toggle, DOUBLE_TAP_MS);
            return;
        }
        clearTimeout(tap.current);
        tap.current = undefined;
        const box = event.currentTarget.getBoundingClientRect();
        const heart = { id: event.timeStamp, x: event.clientX - box.left, y: event.clientY - box.top, tilt: Math.round(Math.random() * 40 - 20) };
        setHearts(list => [...list, heart]);
        if (!mine) popLike();
        setLiked(true);
    };
    const { copied, share } = useShareLink(clip.id, clip.title);
    const artists = clip.animators.split(', ').filter(Boolean);

    useEffect(() => {
        if (!active) return;
        const onKey = (event: KeyboardEvent) => {
            if (event.target instanceof Element && event.target.closest('a, button')) return;
            if (pageKey(event) !== ' ') return;
            event.preventDefault();
            setPaused(value => !value);
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [active]);

    return (
        <section aria-label={clipLabel(clip)} inert={!active} className="relative flex h-dvh snap-start snap-always items-center justify-center overflow-hidden">
            {active && <RecordWatched clip={clip} />}
            {(active || distance === 1)
                ? <FeedVideo clip={clip} active={active} paused={paused} onEnd={() => { if (loop) return false; onEnd(); return true; }} />
                : <div className="relative aspect-video w-full max-w-[calc(100dvh*16/9)]"><ClipImage frame={clip.frame} poster={clip.poster} alt={clipLabel(clip)} /></div>}
            <button type="button" aria-label={paused ? 'Play' : 'Pause'} onClick={onTap} className="absolute inset-0 flex touch-manipulation items-center justify-center select-none focus-visible:outline-none">
                {paused && <span className="flex h-20 w-20 items-center justify-center rounded-full bg-black/65 text-white"><Play size={34} className="ml-1 fill-current" aria-hidden="true" /></span>}
            </button>
            {hearts.map(({ id, x, y, tilt }) => (
                <span key={id} aria-hidden="true" onAnimationEnd={() => setHearts(list => list.filter(heart => heart.id !== id))} style={{ left: x, top: y, '--tilt': `${tilt}deg` } as CSSProperties} className="big-heart pointer-events-none absolute z-10">
                    <Heart size={110} className="fill-rose-500 text-rose-500 drop-shadow-[0_6px_24px_rgba(0,0,0,0.5)]" />
                </span>
            ))}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 bg-gradient-to-t from-black/85 to-transparent px-5 pt-24 pb-[max(1.5rem,env(safe-area-inset-bottom))] md:px-10 md:pb-8">
                <div className="pointer-events-auto min-w-0 text-white">
                    <Link href={`/clips/${clip.id}`} className="block text-xl font-bold tracking-tight underline-offset-4 hover:underline md:text-3xl">{clip.title}</Link>
                    <p className="mt-1 line-clamp-2 text-sm text-white/80 md:text-base">
                        {artists.length ? artists.map((name, i) => (
                            <span key={name}>{i > 0 && ', '}<Link href={artistHref(toTag(name))} prefetch={false} className="underline decoration-white/30 underline-offset-4 hover:decoration-white">{name}</Link></span>
                        )) : 'Unknown animator'}
                    </p>
                    <Link href={`/clips/${clip.id}`} className="btn-smooth mt-4 inline-flex rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-black">Frame by frame</Link>
                </div>
                <div className="pointer-events-auto flex shrink-0 flex-col gap-3">
                    <div className="flex flex-col items-center gap-1">
                        <Action label={mine ? 'Remove your like' : 'Like'} pressed={mine} onClick={() => { if (!mine) popLike(); setLiked(!mine); }}><PopIcon kind="like" on={mine} pops={likePops} size={22} /></Action>
                        {likes > 0 && <span className="text-xs font-semibold tabular-nums text-white">{likes}</span>}
                    </div>
                    <Action label={saved ? 'Remove from favorites' : 'Add to favorites'} pressed={saved} onClick={() => { if (!saved) popSave(); void toggleFavorite(clip); }}><PopIcon kind="favorite" on={saved} pops={savePops} size={22} /></Action>
                    <Action label={copied ? 'Link copied' : 'Share'} onClick={() => void share({})}>{copied ? <Check size={20} aria-hidden="true" /> : <Share2 size={20} aria-hidden="true" />}</Action>
                    <Action label="Stay on this clip" pressed={loop} onClick={onLoop}><Repeat size={20} className={loop ? '' : 'opacity-60'} aria-hidden="true" /></Action>
                </div>
            </div>
        </section>
    );
}

export function ClipFeed() {
    const favorites = useFavorites();
    const watched = useWatched();
    const boxRef = useRef<HTMLDivElement>(null);
    const [clips, setClips] = useState(feed.clips);
    const [at, setAt] = useState(feed.at);
    const [loop, setLoop] = useState(false);
    const [problem, setProblem] = useState(false);
    const filling = useRef(false);
    const history = useRef({ favorites, watched });
    useEffect(() => { history.current = { favorites, watched }; });

    const fill = useCallback(() => {
        if (filling.current) return;
        filling.current = true;
        const add = async () => {
            while (feed.clips.length <= feed.at + AHEAD) {
                const { seen, skipped, liked } = readFeed();
                const taste = readTaste({ favorites: history.current.favorites ?? [], liked, watched: history.current.watched ?? [], skipped });
                if (!await feed.next(taste, new Set(seen))) break;
                setClips(feed.clips);
            }
        };
        // Une panne ne se dit que s'il n'y a plus rien à regarder : sinon, le prochain clip réessaiera.
        void add().catch(() => {}).then(() => {
            filling.current = false;
            setProblem(!feed.clips.length);
        });
    }, []);

    const ready = favorites !== null;
    useEffect(() => { if (ready) fill(); }, [ready, at, fill]);

    const goTo = useCallback((index: number) => {
        const box = boxRef.current;
        if (index < 0 || index >= feed.clips.length) return;
        box?.scrollTo({ top: index * box.clientHeight, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    }, []);

    // Au retour d'un clip : la même place, sans défiler.
    useLayoutEffect(() => {
        const box = boxRef.current;
        box?.scrollTo({ top: feed.at * box.clientHeight, behavior: 'instant' });
        document.body.style.overflow = 'hidden';
        return () => { document.body.style.overflow = ''; };
    }, []);

    const onScroll = () => {
        const box = boxRef.current;
        if (!box) return;
        const index = Math.round(box.scrollTop / box.clientHeight);
        if (index !== feed.at && feed.clips[index]) setAt(feed.at = index);
    };

    // Un clip quitté : passé tout de suite, ou regardé.
    const id = clips[at]?.id;
    useEffect(() => {
        const clip = feed.clips.find(other => other.id === id);
        if (!clip) return;
        const since = performance.now();
        const index = feed.at;
        return () => {
            const quick = performance.now() - since < SKIPPED_MS;
            // Revenir en arrière ou quitter la page n'est pas un avis.
            noteSeen(clip, quick && feed.at > index);
        };
    }, [id]);

    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            const step = { arrowdown: 1, j: 1, arrowup: -1, k: -1 }[pageKey(event) ?? ''];
            if (!step) return;
            event.preventDefault();
            goTo(feed.at + step);
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [goTo]);

    return (
        <div className="fixed inset-0 z-30 bg-black">
            <div ref={boxRef} onScroll={onScroll} className="h-dvh snap-y snap-mandatory overflow-y-auto overscroll-contain [scrollbar-width:none]">
                {clips.map((clip, i) => <FeedClip key={clip.id} clip={clip} distance={i - at} loop={loop} onLoop={() => setLoop(value => !value)} onEnd={() => goTo(i + 1)} />)}
            </div>
            {!clips.length && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-5 px-5 text-center" role="status">
                    <p className="text-muted-foreground">{problem ? 'The clips didn\'t load' : 'Finding clips for you'}</p>
                    {problem && <button type="button" onClick={() => { setProblem(false); fill(); }} className="btn-smooth rounded-full bg-white px-6 py-3 text-sm font-semibold text-black">Try again</button>}
                </div>
            )}
            <div className="absolute top-1/2 right-10 hidden -translate-y-1/2 flex-col gap-3 lg:flex">
                <button type="button" aria-label="Previous clip" title="Previous clip (↑)" disabled={at === 0} onClick={() => goTo(at - 1)} className={`${round} disabled:opacity-35`}><ChevronUp size={22} aria-hidden="true" /></button>
                <button type="button" aria-label="Next clip" title="Next clip (↓)" disabled={at >= clips.length - 1} onClick={() => goTo(at + 1)} className={`${round} disabled:opacity-35`}><ChevronDown size={22} aria-hidden="true" /></button>
            </div>
        </div>
    );
}
