"use client";

import { Check, Info, MessageCircle, Pause, Play, Repeat, Share2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import type { ClipCardData, ClipVersion } from "@/app/type/sakugabooru";
import { clipLabel } from "@/components/clip-card";
import { Ambient } from "@/components/ambient";
import { ClipImage } from "@/components/clip-image";
import { Thumbnail, thumbnailClass } from "@/components/clip-thumbnail";
import { Comments } from "@/components/comments";
import { FeedStudy, tagHref, type Moment } from "@/components/feed-study";
import { PopIcon, usePops } from "@/components/pop-icon";
import { useShareLink } from "@/components/share-button";
import { Sheet } from "@/components/sheet";
import { SilentVideo } from "@/components/silent-video";
import { TapHeart, type Tap } from "@/components/tap-heart";
import { RecordWatched } from "@/components/watched";
import { toggleFavorite, useFavorites, useIsFavorite } from "@/lib/favorites";
import { artistHref } from "@/lib/featured-artists";
import { alternate, Feed, KINDS, readTaste, type Kind } from "@/lib/feed";
import { countAction, countShown, watchLeaving } from "@/lib/feed-count";
import { useFacts, useTall } from "@/lib/feed-facts";
import { takeFirst } from "@/lib/feed-start";
import { noteSeen, readFeed, setFeedKind, useFeedKind } from "@/lib/feed-memory";
import { useLike } from "@/lib/likes";
import { loadLight } from "@/lib/light-video";
import { pageKey } from "@/lib/page-key";
import { prettyTag, toTag } from "@/lib/pretty-tag";
import { savesData } from "@/lib/save-data";
import { STEPS } from "@/lib/stage";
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
/** Animateurs nommés sur la vidéo ; les autres sont dans le lecteur. */
const MAX_NAMES = 3;
/** Le dessous de la vidéo ne se remplit pas pour un clip à peine entrevu. */
const FACTS_MS = 400;
const MAX_TAGS = 8;
/** Glisser de côté : assez loin pour ne pas être un défilement de travers. */
const SIDE_PX = 60;
const SIDE_WHEEL = 12;

/** Un clip met ce temps à laisser la place au suivant. */
const GLIDE_MS = 620;
/** Un pavé tactile continue d'envoyer des mouvements bien après le geste : ils ne comptent pas pour un autre clip. */
const WHEEL_REST_MS = 140;
/** De quoi départager un cran de molette et l'élan d'un pavé tactile. */
const NOTCH = 90;

async function load(source: string, page: number, drawings: boolean): Promise<ClipCardData[]> {
    const response = await fetch(`/api/feed?from=${encodeURIComponent(source)}&page=${page}${drawings ? '&drawings' : ''}`);
    // Un nom que Sakugabooru ne connaît pas : rien à montrer, mais rien de cassé.
    if (response.status === 404) return [];
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json() as Promise<ClipCardData[]>;
}

/** Un fil par choix, gardé tant que l'onglet est ouvert : après avoir ouvert un clip, « retour » ramène au même endroit. */
const feeds: Record<Kind, Feed> = {
    animation: new Feed((source, page) => load(source, page, false)),
    drawings: new Feed((source, page) => load(source, page, true)),
    both: new Feed(async (source, page) => alternate(...await Promise.all([load(source, page, false), load(source, page, true)]))),
};

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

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
        <div ref={boxRef} className="relative overflow-hidden" style={{ aspectRatio: ratio, width: `min(100%, calc(var(--room) * ${ratio}))` }}>
            <ClipImage frame={clip.frame} poster={clip.poster} alt={clipLabel(clip)} priority={active ? 'first' : 'soon'} />
            <SilentVideo ref={ref} />
        </div>
    );
}

const round = "feed-action flex h-12 w-12 landscape:max-lg:h-10 landscape:max-lg:w-10 items-center justify-center rounded-full border border-white/15 bg-black/65 text-white hover:bg-black/85 touch-manipulation";

function Action({ label, pressed, onClick, children }: { label: string; pressed?: boolean; onClick: () => void; children: ReactNode }) {
    return <button type="button" aria-label={label} title={label} aria-pressed={pressed} onClick={onClick} className={round}>{children}</button>;
}

/** Un nombre sous un bouton : le nouveau monte à la place de l'ancien. */
function Count({ value }: { value: number }) {
    return value > 0 && <span key={value} className="feed-count pointer-events-none absolute inset-x-0 top-full landscape:max-lg:hidden text-center text-[11px] leading-3 font-semibold tabular-nums text-white">{compact.format(value)}</span>;
}
const compact = new Intl.NumberFormat('en-US', { notation: 'compact' });

/** Ce qui est ouvert par-dessus le clip : le lecteur image par image, ou les commentaires. */
type Panel = Moment | 'comments';

interface FeedClipProps {
    clip: ClipCardData;
    /** 0 : à l'écran ; 1 : le suivant. */
    distance: number;
    loop: boolean;
    onLoop: () => void;
    onEnd: () => void;
    panel: Panel | null;
    onPanel: (panel: Panel | null) => void;
}

function FeedClip({ clip, distance, loop, onLoop, onEnd, panel, onPanel }: FeedClipProps) {
    const study = panel === 'comments' ? null : panel;
    const talking = panel === 'comments';
    const sectionRef = useRef<HTMLElement>(null);
    const active = distance === 0;
    const [paused, setPaused] = useState(false);
    /** Lancé ou arrêté à la main : le signe ne se montre pas en arrivant sur un clip. */
    const [toggles, setToggles] = useState(0);
    const [wasActive, setWasActive] = useState(active);
    if (wasActive !== active) {
        setWasActive(active);
        setPaused(false);
        setToggles(0);
    }
    const toggle = useCallback(() => {
        setPaused(value => !value);
        setToggles(count => count + 1);
    }, []);
    const saved = useIsFavorite(clip.id);
    const { likes, mine, comments, setLiked } = useLike(clip, active);
    const [likePops, popLike] = usePops();
    const [savePops, popSave] = usePops();
    const [hearts, setHearts] = useState<Tap[]>([]);
    const tap = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    useEffect(() => () => clearTimeout(tap.current), []);

    /** Un toucher met en pause, deux de suite aiment le clip. Toucher encore refait un cœur, sans jamais retirer le like. */
    const onTap = (event: MouseEvent<HTMLButtonElement>) => {
        // Au clavier, il n'y a rien à attendre.
        if (!event.detail) return toggle();
        if (!tap.current && !hearts.length) {
            tap.current = setTimeout(() => { tap.current = undefined; toggle(); }, DOUBLE_TAP_MS);
            return;
        }
        clearTimeout(tap.current);
        tap.current = undefined;
        const box = event.currentTarget.getBoundingClientRect();
        const heart: Tap = { id: event.timeStamp, x: event.clientX - box.left, y: event.clientY - box.top, tilt: Math.round(Math.random() * 30 - 15) };
        if (!mine) {
            popLike();
            countAction('like');
        }
        setHearts(list => [...list, heart]);
        setLiked(true);
    };
    /** L'image à l'écran, pour ouvrir le lecteur dessus. */
    const openStudy = useCallback((stage: ClipVersion | null = null) => {
        const video = [...sectionRef.current?.querySelectorAll('video') ?? []].at(-1);
        if (!video) return;
        const still = document.createElement('canvas');
        still.className = 'pointer-events-none absolute inset-0 h-full w-full object-contain';
        const [width, height] = [video.videoWidth || 1280, video.videoHeight || 720];
        [still.width, still.height] = [width, height];
        if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) still.getContext('2d')?.drawImage(video, 0, 0, width, height);
        // Il repart quand le lecteur se ferme.
        setPaused(false);
        onPanel({ time: video.currentTime, width, height, still, stage });
    }, [onPanel]);
    const { copied, share } = useShareLink(clip.id, clip.title);
    // Sur un écran en hauteur : les autres étapes du plan, sinon ses tags, sous la vidéo.
    const facts = useFacts(clip.id, useTall() && active, FACTS_MS);
    const stages = facts?.versions.filter(({ id }) => id !== clip.id) ?? [];
    const tags = facts?.tags.filter(({ type, name }) => type !== 'artist' && type !== 'copyright' && name !== 'animated').slice(0, MAX_TAGS) ?? [];
    const artists = clip.animators.split(', ').filter(Boolean);
    // Un nom de plus tient dans la place de « +1 ».
    const named = artists.length > MAX_NAMES + 1 ? artists.slice(0, MAX_NAMES) : artists;

    useEffect(() => {
        if (!active || panel) return;
        const onKey = (event: KeyboardEvent) => {
            const key = pageKey(event);
            if (key === ' ' && !(event.target instanceof Element && event.target.closest('a, button'))) toggle();
            else if (key === 'c') onPanel('comments');
            else if (key === 'arrowleft' || key === 'arrowright') openStudy();
            else return;
            event.preventDefault();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [active, panel, onPanel, openStudy, toggle]);

    // Glisser de côté, au doigt ou au pavé tactile, ouvre aussi la carte.
    useEffect(() => {
        const section = sectionRef.current;
        if (!section || !active || panel) return;
        let from: Touch | undefined;
        const onStart = (event: TouchEvent) => {
            // La rangée des étapes glisse elle-même de côté.
            const row = (event.target as Element).closest('.feed-more');
            from = event.touches.length === 1 && !row ? event.touches[0] : undefined;
        };
        const onEnd = (event: TouchEvent) => {
            const to = event.changedTouches[0];
            if (!from || !to) return;
            const [dx, dy] = [Math.abs(to.clientX - from.clientX), Math.abs(to.clientY - from.clientY)];
            from = undefined;
            if (dx > SIDE_PX && dx > dy * 2) openStudy();
        };
        const onWheel = (event: WheelEvent) => { if (Math.abs(event.deltaX) > SIDE_WHEEL && Math.abs(event.deltaX) > Math.abs(event.deltaY) * 2) openStudy(); };
        section.addEventListener('touchstart', onStart, { passive: true });
        section.addEventListener('touchend', onEnd);
        section.addEventListener('wheel', onWheel, { passive: true });
        return () => {
            section.removeEventListener('touchstart', onStart);
            section.removeEventListener('touchend', onEnd);
            section.removeEventListener('wheel', onWheel);
        };
    }, [active, panel, openStudy]);

    return (
        <section ref={sectionRef} aria-label={clipLabel(clip)} inert={!active} data-comments={talking || undefined} className="feed-clip relative h-dvh snap-start snap-always overflow-hidden">
            {active && <RecordWatched clip={clip} />}
            {/* Bouge avec le défilement : voir « follow ». */}
            <div className="feed-scene feed-room absolute inset-0 flex items-center justify-center overflow-hidden">
            {Math.abs(distance) <= 1 && clip.poster && <Ambient poster={clip.poster} live={active && !study} />}
            {(active || distance === 1)
                ? <FeedVideo clip={clip} active={active} paused={paused || Boolean(study)} onEnd={() => { if (loop || panel) return false; onEnd(); return true; }} />
                : <div className="relative aspect-video w-full max-w-[calc(var(--room)*16/9)]"><ClipImage frame={clip.frame} poster={clip.poster} alt={clipLabel(clip)} /></div>}
            </div>
            <button type="button" aria-label={paused ? 'Play' : 'Pause'} onClick={onTap} className="feed-room absolute inset-0 flex touch-manipulation items-center justify-center select-none focus-visible:outline-none">
                {toggles > 0 && (
                    <span key={toggles} aria-hidden="true" className={`${paused ? 'feed-stop' : 'feed-go'} flex h-20 w-20 items-center justify-center rounded-full bg-black/55 text-white`}>
                        {paused ? <Play size={34} className="ml-1 fill-current" /> : <Pause size={32} className="fill-current" />}
                    </span>
                )}
            </button>
            {hearts.map(heart => <TapHeart key={heart.id} tap={heart} onDone={() => setHearts(list => list.filter(({ id }) => id !== heart.id))} />)}
            <div data-on={active || undefined} className="feed-info pointer-events-none [&_a]:pointer-events-auto [&_button]:pointer-events-auto absolute inset-x-0 bottom-0 flex flex-col bg-gradient-to-t from-black/80 to-transparent px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] portrait:h-(--under) md:px-10 landscape:flex-row landscape:items-end landscape:justify-between landscape:gap-4 landscape:pt-12 landscape:pb-6 lg:landscape:pb-8">
                <div className="min-w-0 text-white portrait:mb-auto">
                    <button type="button" onClick={() => openStudy()} className="block text-left text-base font-bold tracking-tight underline-offset-4 hover:underline md:text-lg">{clip.title}</button>
                    <p className="mt-0.5 max-h-[2.6rem] overflow-hidden text-sm text-white/80">
                        {named.length ? named.map((name, i) => (
                            <span key={name}>{i > 0 && ', '}<Link href={artistHref(toTag(name))} prefetch={false} className="underline decoration-white/30 underline-offset-4 hover:decoration-white">{name}</Link></span>
                        )) : 'Unknown animator'}
                        {named.length < artists.length && <> <button type="button" onClick={() => openStudy()} aria-label={`Show all ${artists.length} animators`} className="font-semibold text-white hover:underline">+{artists.length - named.length}</button></>}
                    </p>
                    {clip.stages && clip.stages.join() !== STEPS.finished.label && clip.stages.length > 0 && <p className="mt-1 text-xs font-medium text-white/60">{clip.stages.join(' → ')}</p>}
                </div>
                <div className="flex shrink-0 justify-between gap-1 landscape:gap-3 portrait:max-w-md landscape:flex-col landscape:max-lg:gap-1.5">
                    <Action label="Frame by frame, drawings and info" onClick={() => openStudy()}><Info size={21} aria-hidden="true" /></Action>
                    <div className="relative">
                        <Action label={mine ? 'Remove your like' : 'Like'} pressed={mine} onClick={() => { if (!mine) { popLike(); countAction('like'); } setLiked(!mine); }}><PopIcon kind="like" on={mine} pops={likePops} size={22} /></Action>
                        <Count value={likes} />
                    </div>
                    <div className="relative">
                        <Action label="Comments" onClick={() => onPanel('comments')}><MessageCircle size={22} aria-hidden="true" /></Action>
                        <Count value={comments} />
                    </div>
                    <Action label={saved ? 'Remove from favorites' : 'Add to favorites'} pressed={saved} onClick={() => { if (!saved) { popSave(); countAction('favorite'); } void toggleFavorite(clip); }}><PopIcon kind="favorite" on={saved} pops={savePops} size={22} /></Action>
                    <Action label={copied ? 'Link copied' : 'Share'} onClick={() => { countAction('share'); void share({}); }}>{copied ? <Check size={20} className="pop" aria-hidden="true" /> : <Share2 size={20} aria-hidden="true" />}</Action>
                    <Action label="Stay on this clip" pressed={loop} onClick={onLoop}><Repeat size={20} className={`transition-[rotate,opacity] duration-500 ${loop ? 'rotate-180' : 'opacity-60'}`} aria-hidden="true" /></Action>
                </div>
                {/* La place est gardée : rien ne bouge quand il arrive. */}
                <div className="feed-more -mx-5 mt-4 h-18 shrink-0 md:-mx-10">
                    {stages.length > 0 ? (
                        <div className="flex gap-2.5 overflow-x-auto px-5 [scrollbar-width:none] md:px-10">
                            {stages.map(version => <button key={version.id} type="button" onClick={() => openStudy(version)} className={`${thumbnailClass(false)} h-18`}><Thumbnail version={version} current={false} /></button>)}
                        </div>
                    ) : (
                        <div className="flex h-full flex-wrap content-start gap-2 overflow-hidden px-5 md:px-10">
                            {tags.map(tag => <Link key={tag.name} href={tagHref(tag)} prefetch={false} className="rounded-full border border-white/15 bg-black/40 px-3 py-1 text-[13px] leading-5 text-white/85 hover:border-white/35">{prettyTag(tag.name).toLowerCase()}</Link>)}
                        </div>
                    )}
                </div>
            </div>
            {study && active && <FeedStudy clip={clip} moment={study} onClose={() => onPanel(null)} />}
            {talking && active && (
                // La vidéo continue : au-dessus sur un téléphone, à côté sur un grand écran.
                <Sheet label="Comments" onClose={() => onPanel(null)} className="feed-talk inset-x-0 landscape:left-auto landscape:w-(--side) landscape:border-l">
                    <div className="px-5 pb-[max(2rem,env(safe-area-inset-bottom))]"><Comments clipId={clip.id} /></div>
                </Sheet>
            )}
        </section>
    );
}

function FeedList({ feed }: { feed: Feed }) {
    const favorites = useFavorites();
    const watched = useWatched();
    const boxRef = useRef<HTMLDivElement>(null);
    const [clips, setClips] = useState(() => {
        const first = takeFirst();
        if (first) feed.open(first);
        return feed.clips;
    });
    const [at, setAt] = useState(feed.at);
    const [panel, setPanel] = useState<Panel | null>(null);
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
    }, [feed]);

    const ready = favorites !== null;
    useEffect(() => { if (ready) fill(); }, [ready, at, fill]);

    /** Chaque clip s'éloigne un peu en partant, et s'approche en arrivant. */
    const follow = useCallback(() => {
        const box = boxRef.current;
        if (!box || calm()) return;
        const place = box.scrollTop / box.clientHeight;
        box.toggleAttribute('data-moving', Math.abs(place - Math.round(place)) > 0.002);
        for (let i = Math.max(0, Math.floor(place) - 1); i <= Math.ceil(place) + 1; i++) {
            const [scene, info] = ['.feed-scene', '.feed-info'].map(name => box.children[i]?.querySelector<HTMLElement>(name));
            if (!scene || !info) continue;
            const away = Math.min(1, Math.abs(i - place));
            scene.style.transform = away ? `scale(${1 - away * 0.1})` : '';
            scene.style.opacity = away ? String(1 - away * 0.55) : '';
            // Le titre s'efface avant de passer sous le menu.
            info.style.opacity = away ? String(Math.max(0, 1 - away * 2.5)) : '';
            scene.style.borderRadius = away ? `${Math.min(1, away * 5) * 28}px` : '';
        }
    }, []);

    const gliding = useRef(0);
    const goTo = useCallback((index: number) => {
        const box = boxRef.current;
        if (!box || index < 0 || index >= feed.clips.length) return;
        cancelAnimationFrame(gliding.current);
        const [from, to] = [box.scrollTop, index * box.clientHeight];
        if (calm()) return box.scrollTo({ top: to, behavior: 'instant' });
        // Le navigateur cale chaque clip de lui-même : pendant le trajet, il gênerait.
        box.style.scrollSnapType = 'none';
        let start = 0;
        const move = (now: number) => {
            start ||= now;
            const part = Math.min(1, (now - start) / GLIDE_MS);
            // Part vite, arrive doucement.
            box.scrollTo({ top: from + (to - from) * (1 - (1 - part) ** 4), behavior: 'instant' });
            if (part < 1) gliding.current = requestAnimationFrame(move);
            else {
                gliding.current = 0;
                box.style.scrollSnapType = '';
            }
        };
        gliding.current = requestAnimationFrame(move);
    }, [feed]);

    // Au retour d'un clip : la même place, sans défiler.
    useLayoutEffect(() => {
        const box = boxRef.current;
        box?.scrollTo({ top: feed.at * box.clientHeight, behavior: 'instant' });
        document.body.style.overflow = 'hidden';
        return () => {
            cancelAnimationFrame(gliding.current);
            document.body.style.overflow = '';
        };
    }, [feed]);

    const onScroll = () => {
        const box = boxRef.current;
        if (!box) return;
        follow();
        const index = Math.round(box.scrollTop / box.clientHeight);
        if (index === feed.at || !feed.clips[index]) return;
        feed.show(index);
        setAt(index);
    };

    // À la souris ou au pavé tactile, un geste vaut un clip. Au doigt, le défilement du téléphone est déjà le bon.
    const open = Boolean(panel);
    useEffect(() => {
        const box = boxRef.current;
        if (!box || open) return;
        let last = 0;
        let left = 0;
        const onWheel = (event: WheelEvent) => {
            if (event.ctrlKey) return;
            event.preventDefault();
            if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
            const now = event.timeStamp;
            const rested = now - last > WHEEL_REST_MS;
            last = now;
            const notch = event.deltaMode !== 0 || Math.abs(event.deltaY) >= NOTCH;
            if (now - left < GLIDE_MS * 0.8 || !(rested || notch)) return;
            left = now;
            goTo(feed.at + Math.sign(event.deltaY));
        };
        box.addEventListener('wheel', onWheel, { passive: false });
        return () => box.removeEventListener('wheel', onWheel);
    }, [feed, goTo, open]);

    // Le bouton « retour » du téléphone ferme le lecteur, au lieu de quitter le fil.
    const show = useCallback((next: Panel | null) => {
        if (!next) return window.history.back();
        countAction(next === 'comments' ? 'comments' : 'study');
        window.history.pushState(null, '');
        setPanel(next);
    }, []);
    useEffect(() => {
        if (!open) return;
        const close = () => setPanel(null);
        const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape' && !document.fullscreenElement && !document.querySelector('dialog[open]')) window.history.back(); };
        window.addEventListener('popstate', close);
        window.addEventListener('keydown', onKey);
        return () => {
            window.removeEventListener('popstate', close);
            window.removeEventListener('keydown', onKey);
        };
    }, [open]);

    // Un clip quitté : passé tout de suite, ou regardé.
    const id = clips[at]?.id;
    useEffect(() => {
        const clip = feed.clips.find(other => other.id === id);
        if (!clip) return;
        countShown(clip.id);
        const since = performance.now();
        const index = feed.at;
        return () => {
            const quick = performance.now() - since < SKIPPED_MS;
            // Revenir en arrière ou quitter la page n'est pas un avis.
            noteSeen(clip, quick && feed.at > index);
        };
    }, [id, feed]);

    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            const key = pageKey(event) ?? '';
            // Dans le lecteur, ce sont les touches de la page d'un clip.
            const step = (open ? { n: 1, p: -1 } : { arrowdown: 1, j: 1, n: 1, pagedown: 1, arrowup: -1, k: -1, p: -1, pageup: -1 } as Record<string, number>)[key as 'n'];
            if (!step) return;
            event.preventDefault();
            if (open) window.history.back();
            goTo(feed.at + step);
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [feed, goTo, open]);

    return (
        <>
            <div ref={boxRef} onScroll={onScroll} className={`h-dvh snap-y snap-mandatory overscroll-contain [scrollbar-width:none] ${open ? 'overflow-hidden' : 'overflow-y-auto'}`}>
                {clips.map((clip, i) => <FeedClip key={clip.id} clip={clip} distance={i - at} loop={loop} onLoop={() => setLoop(value => !value)} onEnd={() => goTo(i + 1)} panel={i === at ? panel : null} onPanel={show} />)}
            </div>
            {!clips.length && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-5 px-5 text-center" role="status">
                    <p className="text-muted-foreground">{problem ? 'The clips didn\'t load' : 'Finding clips for you'}</p>
                    {problem && <button type="button" onClick={() => { setProblem(false); fill(); }} className="btn-smooth rounded-full bg-white px-6 py-3 text-sm font-semibold text-black">Try again</button>}
                </div>
            )}
        </>
    );
}

const kinds = Object.keys(KINDS) as Kind[];

export function ClipFeed() {
    const kind = useFeedKind();
    useEffect(watchLeaving, []);
    return (
        <div className="group/feed fixed inset-0 z-30 bg-black">
            {kind && <FeedList key={kind} feed={feeds[kind]} />}
            {/* Caché quand le lecteur image par image prend toute la place. */}
            <div role="group" aria-label="What to show" className="absolute top-[4.75rem] left-1/2 z-10 flex -translate-x-1/2 gap-1 group-has-[.study]/feed:hidden landscape:left-1.5 landscape:translate-x-0 landscape:flex-col landscape:items-start landscape:gap-0 md:landscape:left-6.5">
                {kinds.map(name => (
                    <button
                        key={name}
                        type="button"
                        aria-pressed={kind === name}
                        onClick={() => setFeedKind(name)}
                        className="relative px-3.5 py-2 text-[15px] landscape:text-sm lg:landscape:text-[15px] font-semibold text-white/70 [text-shadow:0_1px_6px_rgba(0,0,0,0.55)] transition-colors duration-200 hover:text-white aria-pressed:text-white after:absolute after:inset-x-0 after:bottom-0.5 after:mx-auto landscape:after:ml-3.5 after:h-[3px] after:w-6 after:origin-center after:scale-x-0 after:rounded-full after:bg-white after:transition-transform after:duration-300 aria-pressed:after:scale-x-100 touch-manipulation"
                    >
                        {KINDS[name]}
                    </button>
                ))}
            </div>
        </div>
    );
}
