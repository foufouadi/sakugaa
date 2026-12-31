"use client";

import { ArrowLeftRight, ChevronLeft, ChevronRight, Columns2, Layers2, Pause, Play, RotateCcw } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { ClipPlayer, iconButton, SpeedPicker, type ClipPlayerHandle, type Together } from "@/components/clip-player";
import { playOpening, useWipe, WipeLayers, type Wipe } from "@/components/wipe";
import { LEFT_OF_CUT, moveCut, Reveal, RIGHT_OF_CUT } from "@/components/reveal";
import { SharedTimeline } from "@/components/shared-timeline";
import { HoldButton } from "@/components/hold-button";
import { caption, Thumbnail, thumbnailClass } from "@/components/clip-thumbnail";
import { NoMatchNote } from "@/components/no-match-note";
import { CompareVideo } from "@/components/compare-video";
import { FilmBar } from "@/components/film-bar";
import { FixStepTitle, FixSync, phaseOf, PickSide, StaysStill, WholeClip } from "@/components/fix-sync";
import { FrameCount } from "@/components/frame-count";
import { FullImage } from "@/components/full-image";
import { line, MatchQuestion, small } from "@/components/match-question";
import { MatchPreview, MatchProgressBar, showProgress } from "@/components/match-progress";
import { useMatchFix } from "@/components/use-match-fix";
import { forgetVideos, frameStill, matchClips, matchStill, unlockVideos, type MatchProgress } from "@/lib/align";
import { pairKey, recordOf, type MatchRecord, type Rates, type SentFix, type StillRecord } from "@/lib/match-record";
import { shareMatch, storedMatch, type StoredMatch } from "@/lib/match-store";
import { commonRange, followRate, hasExtra, paceTo, placeAnywhere, placeFor, RESEEK, watchDelay, type Piece } from "@/lib/pieces";
import { FRAME } from "@/lib/frame-rate";
import { evenFrames, type FrameReader, type Frames } from "@/lib/frame-reader";
import { openFilms } from "@/lib/films";
import { isPending, openScene } from "@/lib/sync-fix";
import type { ClipVersion } from "@/app/type/sakugabooru";

const MIDDLE_OF_FIRST_FRAME = FRAME / 2;
/** Écart toléré pendant la lecture, en secondes, avant de rattraper en douceur. */
const DRIFT = 0.006;
/** Au-delà, une vidéo a sauté ou s'est arrêtée pour charger : on la replace. */
const JUMP = 0.25;
/** Images prêtes avant de lancer, ou de reprendre après une attente. */
const READY = 6;
/** Sur un long plan, le résultat se revoit à partir de là, en secondes avant l'image choisie. */
const BEFORE = 1.5;
/** Au moins ça de chaque côté de l'image choisie, en secondes. */
const AROUND = 1;
/** La scène dessinée prend moins que cette part du clip : la barre ne montre qu'elle. */
const SCENE_ONLY = 0.7;
/** De chaque côté de cette scène, au moins, en secondes. */
const SEARCH_AROUND = 3;
/** Plus d'une image d'écart avec le calage trouvé : quelqu'un a déplacé un côté à la main. */
const BY_HAND = 0.06;

/** Choix gardé d'une visite à l'autre ; noir et blanc au départ. */
const GRAY_KEY = 'sakugaa:compare-gray';

/** Ramène un moment dans la vidéo : les dessins ne couvrent pas toute l'animation. */
const within = (time: number, video: { duration: number }) => Math.max(MIDDLE_OF_FIRST_FRAME, Math.min(video.duration - MIDDLE_OF_FIRST_FRAME, time));

function readGray() {
    try { return localStorage.getItem(GRAY_KEY) !== 'off'; } catch { return true; }
}

interface SideProps {
    title: string;
    versions: ClipVersion[];
    selected: ClipVersion;
    /** À lire comme une vidéo, sinon c'est une image. */
    playable: boolean;
    onSelect: (version: ClipVersion) => void;
    playerRef: RefObject<ClipPlayerHandle | null>;
    /** Recherche en cours : le lecteur arrive avec sa vidéo déjà téléchargée et calée. */
    searching: boolean;
    src: string;
    film: FrameReader | undefined;
    startTime: number;
    fps?: number | undefined;
    /** Vue superposée : les deux côtés occupent la même place, sans titre ni vignettes. */
    stacked: boolean;
    /** Les commandes du lecteur sont remplacées par celles des deux vidéos. */
    bare: boolean;
    /** Partie visible de ce côté, pour celui qui est posé au-dessus. */
    clip?: string | undefined;
    /** Place d'un dessin fixe pour qu'il tombe exactement sur l'image de la vidéo. */
    fit?: CSSProperties | undefined;
    /** Petit mot posé sur la vidéo. */
    note?: ReactNode;
    /** Sous ce côté pendant une correction ; la même place est gardée tant qu'il choisit, pour que l'image ne change pas de taille. */
    foot?: ReactNode;
    /** Pendant une correction : on ne change pas de version. */
    fixing: boolean;
    isEmpty?: () => boolean;
    together?: Together | undefined;
    onMove: () => void;
    /** Découvre la version suivante quand on en change. */
    wipe: Wipe;
}

const SCREEN = 16 / 9;
/** Agrandit la feuille pour que sa partie filmée remplisse l'image de la vidéo. */
function fitStill({ framing, ratio, sheet }: StillRecord): CSSProperties | undefined {
    if (!framing) return undefined;
    const width = Math.min(1, ratio / SCREEN) / framing.zoom * 100;
    const height = width * SCREEN / sheet;
    return { position: 'absolute', maxWidth: 'none', width: `${width}%`, height: `${height}%`, left: `${50 - (0.5 + framing.dx) * width}%`, top: `${50 - (0.5 + framing.dy) * height}%` };
}

const PHONE = '(max-width: 1023px)';
const watchPhone = (change: () => void) => {
    const query = window.matchMedia(PHONE);
    query.addEventListener('change', change);
    return () => query.removeEventListener('change', change);
};
/** Écran étroit : les deux vidéos sont l'une sous l'autre. */
const usePhone = () => useSyncExternalStore(watchPhone, () => window.matchMedia(PHONE).matches, () => false);

/** Attend d'avoir de quoi lire : lancer un côté avant l'autre casserait le calage. */
function ready(video: HTMLVideoElement): Promise<void> {
    if (video.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) return Promise.resolve();
    return new Promise(resolve => {
        video.addEventListener('canplay', () => resolve(), { once: true });
        // Safari sur iPhone peut attendre la lecture pour charger : on finit par lancer quand même.
        setTimeout(resolve, 2500);
    });
}

function Side({ title, versions, selected, playable, onSelect, playerRef, searching, src, film, startTime, fps, stacked, bare, clip, fit, note, foot, fixing, isEmpty, together, onMove, wipe }: SideProps) {
    const { boxRef, copyRef, edgeRef, reveal } = wipe;
    useLayoutEffect(() => reveal(), [selected.id, reveal]);
    return (
        <section className={`min-w-0 ${stacked ? '[grid-area:1/1]' : ''}`} style={clip ? { clipPath: clip, zIndex: 1 } : undefined}>
            <h3 className={stacked ? 'sr-only' : `flex items-baseline gap-2 mb-2 font-bold text-foreground ${!bare ? '' : fixing ? 'max-lg:sr-only' : 'max-lg:mb-1 max-lg:text-sm'}`}>
                {/* Le détail passe à la ligne, et disparaît, s'il n'a plus la place d'être lu. */}
                <span className={`min-w-0 flex flex-wrap items-baseline gap-x-2 overflow-hidden ${bare ? 'h-5 lg:h-6' : 'h-6'}`}>
                    <span className="max-w-full truncate">{title}</span>
                    <span className="flex-1 min-w-16 text-sm font-normal text-muted-foreground truncate">{caption(selected) !== title && caption(selected)}</span>
                </span>
                {bare && playable && !searching && <FrameCount player={playerRef} film={film} fps={fps} isEmpty={isEmpty} />}
            </h3>
            <div ref={boxRef} className={`relative rounded-2xl overflow-hidden border border-border ${playable || stacked ? 'bg-black' : ''}`}>
                {playable && searching ? (
                    <MatchPreview poster={selected.frame || selected.poster} bare={bare} />
                ) : playable ? (
                    <ClipPlayer
                        key={src}
                        ref={playerRef}
                        clipId={selected.id}
                        src={src}
                        film={film}
                        poster={selected.frame || selected.poster}
                        width={16}
                        height={9}
                        title={`${selected.title}, ${caption(selected)}`}
                        start={{ time: startTime, ...(fps && { fps }) }}
                        bare={bare}
                        together={together}
                        onMove={onMove}
                    />
                ) : (
                    <a href={selected.fullSrc} target="_blank" rel="noopener noreferrer" title="Open the full image" className="relative block aspect-video overflow-hidden">
                        <FullImage src={selected.imageSrc} fullSrc={selected.fullSrc} alt={`${selected.title}, ${caption(selected)}`} className="block w-full aspect-video object-contain" style={stacked ? fit : undefined} />
                    </a>
                )}
                {note}
                <WipeLayers copyRef={copyRef} edgeRef={edgeRef} />
            </div>
            {foot !== undefined && <div className="h-[var(--foot)] pt-1.5 lg:pt-2 flex items-center justify-center">{foot}</div>}
            {!stacked && !fixing && <VersionList versions={versions} selected={selected} onSelect={onSelect} className={bare ? 'hidden lg:flex' : 'flex'} />}
        </section>
    );
}

interface VersionListProps { versions: ClipVersion[]; selected: ClipVersion; onSelect: (version: ClipVersion) => void; className?: string }

/** Les autres versions d'un côté, à choisir. */
function VersionList({ versions, selected, onSelect, className = 'flex' }: VersionListProps) {
    if (versions.length < 2) return null;
    return (
        <ul className={`${className} gap-2 overflow-x-auto mt-3 pb-2`}>
            {versions.map(version => (
                <li key={version.id} className="shrink-0 w-32">
                    <button type="button" aria-pressed={version.id === selected.id} onClick={() => onSelect(version)} className={`w-full ${thumbnailClass(version.id === selected.id)}`}>
                        <Thumbnail version={version} current={version.id === selected.id} />
                    </button>
                </li>
            ))}
        </ul>
    );
}

interface ClipCompareProps {
    /** Nom du clip. */
    title: string;
    /** En haut de la fenêtre, où placer le choix de la vue. */
    bar: HTMLElement | null;
    left: { title: string; versions: ClipVersion[]; initial: ClipVersion };
    right: { title: string; versions: ClipVersion[]; initial: ClipVersion };
}

/** Ce que l'on sait d'une paire : son calage (null s'il a fallu renoncer), et le fichier à lire de chaque côté. */
interface Search { pair: string; found: StoredMatch | null; sources: [string, string] }

/**
 * Deux versions côte à côte. Chaque lecteur garde ses commandes, pour caler les deux
 * côtés sur la même image ; la barre commune les pilote ensuite en gardant ce calage.
 */
export function ClipCompare({ title, bar, left, right }: ClipCompareProps) {
    const leftRef = useRef<ClipPlayerHandle>(null);
    const rightRef = useRef<ClipPlayerHandle>(null);
    const [leftClip, setLeftClip] = useState(left.initial);
    const [rightClip, setRightClip] = useState(right.initial);
    const [overlaid, setStacked] = useState(false);
    const stageRef = useRef<HTMLDivElement>(null);
    const wipeA = useWipe();
    const wipeB = useWipe();
    // Une seule fois, à l'ouverture.
    const opening = useRef([wipeA, wipeB] as const);
    useLayoutEffect(() => playOpening(...opening.current), []);
    const cutRef = useRef<HTMLInputElement>(null);
    const [playing, setPlaying] = useState(false);
    const [speed, setSpeed] = useState(1);

    /** Avance de la vidéo de droite sur celle de gauche, en secondes. */
    const offset = useRef(0);
    /** La lecture suit le calage trouvé, qui peut changer d'un plan à l'autre. */
    const following = useRef(false);
    const loopRequest = useRef(0);
    /** Change à chaque lecture ou pause demandée, pour oublier un départ encore en attente. */
    const attempt = useRef(0);
    /** Lecture par paires d'images, choisies ici et non par chaque lecteur. */
    const paired = useRef(false);
    const delays = useRef<ReturnType<typeof watchDelay>[]>([]);

    /** Paire bloquée par l'iPhone en attendant un toucher. */
    const [blocked, setBlocked] = useState('');
    const phone = usePhone();
    const rootRef = useRef<HTMLDivElement>(null);
    const pair = `${leftClip.id} ${rightClip.id}`;
    /** Paire avec un GIF que ce navigateur ne sait pas lire comme une vidéo : il reste une image. */
    const [unreadable, setUnreadable] = useState('');
    const linked = Boolean(leftClip.movingSrc && rightClip.movingSrc) && unreadable !== pair;
    /** Une vidéo d'un côté, un dessin fixe de l'autre. */
    const withStill = Boolean(leftClip.movingSrc) !== Boolean(rightClip.movingSrc);
    const [first, second] = withStill && !leftClip.movingSrc ? [rightClip, leftClip] : [leftClip, rightClip];
    const key = linked || withStill ? pairKey(first.movingSrc, withStill ? second.imageSrc : second.movingSrc) : '';

    const [search, setSearch] = useState<Search | null>(null);
    const known = search?.pair === pair ? search : null;
    const found = known?.found ?? null;
    const isPlayable = (clip: ClipVersion) => clip.isVideo || linked || (withStill && Boolean(clip.movingSrc) && Boolean(!known || found));
    const [leftSrc, rightSrc] = known?.sources ?? [leftClip.movingSrc, rightClip.movingSrc];
    /** Vidéos à ouvrir, une fois leur calage connu. Nos lecteurs n'arrivent qu'ensuite ; ceux du navigateur ne servent que s'il ne sait pas sortir les images. */
    const toOpen = found ? `${leftSrc} ${rightSrc}` : '';
    const [opened, setOpened] = useState<{ key: string; films: (FrameReader | null)[] | null } | null>(null);
    const films = opened?.key === toOpen ? opened.films : null;
    const searching = (linked || withStill) && (!known || (toOpen !== '' && opened?.key !== toOpen));
    const [filmA, filmB] = films ?? [];
    const fps = (found && 'pieces' in found.result ? found.result.fps : undefined) ?? (filmA && filmB ? [filmA.fps, filmB.fps] as Rates : undefined);

    const { pieces, liveRef, still, status, state, fixing, toolRef, said, ...match } = useMatchFix({
        pair: key,
        clips: [first.id, second.id],
        title,
        found,
        fps,
        read: async (signal, onRead) => (filmA && filmB ? openScene([filmA, filmB], [leftSrc, rightSrc], signal, onRead) : null),
    });
    /** Pour corriger, il faut voir les deux images entières. */
    const stacked = overlaid && !fixing;
    const fit = still ? fitStill(still) : undefined;
    /** Pendant une correction, on parcourt toute l'animation, même là où il n'y a pas de dessin. */
    const whole = useRef(false);
    useEffect(() => { whole.current = fixing; });

    /** Pendant une correction : côté qui ne bouge plus pendant qu'on cherche sa paire de l'autre ; null : les deux bougent ensemble. */
    const [kept, setKept] = useState<0 | 1 | null>(null);
    /** La même chose, lue par les gestes et par ce qui se redessine à chaque image. */
    const keptRef = useRef<0 | 1 | null>(null);
    const holdSide = (side: 0 | 1 | null) => {
        keptRef.current = side;
        setKept(side);
    };
    /** Il garde ce qu'il vient de corriger, et cherche une autre image avant d'envoyer. */
    const [going, setGoing] = useState(false);
    /** Scène dessinée, en secondes d'animation, quand le clip est bien plus long : la barre ne montre qu'elle. */
    const [scene, setScene] = useState<{ from: number; to: number } | null>(null);
    const [wholeBar, setWholeBar] = useState(false);
    /** Un seul côté est en train de jouer. */
    const alone = useRef(false);

    /** Image demandée par le lien (« &at= », en secondes), depuis /admin. */
    const [asked, setAsked] = useState(() => Number(new URLSearchParams(window.location.search).get('at')) || 0);
    // Sinon, premier moment où les deux vidéos montrent la même chose.
    const openA = still?.time ?? (asked > 0 ? asked : (pieces ? commonRange(pieces, Infinity, Infinity).from : 0) + MIDDLE_OF_FIRST_FRAME);
    const openB = pieces ? placeAnywhere(pieces, openA, Infinity).time : openA;

    const [gray, setGray] = useState(() => readGray());
    const changeGray = (value: boolean) => {
        setGray(value);
        try { localStorage.setItem(GRAY_KEY, value ? 'on' : 'off'); } catch { /* Stockage refusé : le choix vaut pour cette fois. */ }
    };

    const stop = useCallback(() => {
        cancelAnimationFrame(loopRequest.current);
        delays.current.splice(0).forEach(delay => delay.stop());
        loopRequest.current = 0;
        paired.current = false;
        leftRef.current?.release();
        rightRef.current?.release();
        setPlaying(false);
    }, []);

    useEffect(() => () => cancelAnimationFrame(loopRequest.current), []);
    useEffect(() => forgetVideos, []);

    /** Calage trouvé et pas en cours de correction : aucun côté ne se déplace seul, il fait foi. */
    const locked = linked && pieces !== null && !fixing && (key !== '' || phone || stacked);

    /** Place de la vidéo de droite d'après le calage ; null s'il n'y en a pas, ou si un côté a été déplacé à la main. */
    const placeAt = useCallback((time: number) => {
        const [a, b] = [leftRef.current, rightRef.current];
        if (!liveRef.current || !a || !b || (fixing && keptRef.current !== null)) return null;
        const place = placeAnywhere(liveRef.current, time, b.video.duration);
        if (locked || fixing || (loopRequest.current && following.current)) return place;
        return Math.abs(placeAnywhere(liveRef.current, a.time(), b.video.duration).time - b.time()) > BY_HAND ? null : place;
    }, [liveRef, locked, fixing]);

    const isEmpty = useCallback(() => Boolean(leftRef.current && placeAt(leftRef.current.time())?.held), [placeAt]);

    /** Passage que l'on peut parcourir : celui des dessins ou, pendant une correction, toute l'animation. */
    const passage = useCallback(() => {
        const [a, b] = [leftRef.current, rightRef.current];
        if (!a || !b || !(a.video.duration > 0) || !(b.video.duration > 0)) return null;
        const [time, { duration }] = [a.time(), a.video];
        if (fixing) return { from: 0, to: duration };
        if (liveRef.current && placeAt(time)) return commonRange(liveRef.current, duration, b.video.duration);
        // Un côté déplacé à la main : seul cet écart compte.
        const gap = b.time() - time;
        return { from: Math.max(0, -gap), to: Math.min(duration, b.video.duration - gap) };
    }, [liveRef, placeAt, fixing]);

    const pause = useCallback(() => {
        const [a, b] = [leftRef.current, rightRef.current];
        attempt.current++;
        if (alone.current) {
            alone.current = false;
            for (const player of [a, b]) {
                if (!player || player.video.paused) continue;
                player.video.pause();
                player.seek(player.time());
            }
        }
        if (!a || !b || !loopRequest.current) return setPlaying(false);
        if (paired.current) {
            // La paire affichée est la bonne : chaque lecteur va sur la sienne, sauf celui que l'on déplace à la main.
            const [timeA, timeB] = [a.time(), b.time()];
            a.video.pause();
            b.video.pause();
            if (!a.video.playbackRate) a.video.playbackRate = b.video.playbackRate;
            if (!a.video.seeking) a.seek(timeA);
            if (!b.video.seeking) b.seek(timeB);
            return stop();
        }
        stop();
        a.video.pause();
        b.video.pause();
        b.video.playbackRate = a.video.playbackRate;
        // L'utilisateur est en train de déplacer un seul côté : il refait son calage.
        if (a.video.seeking || b.video.seeking) return;
        // Les deux s'arrêtent à quelques millisecondes d'écart : on remet le calage exact.
        const time = a.time();
        const other = following.current && liveRef.current ? placeFor(liveRef.current, time).time : time + offset.current;
        a.seek(time);
        if (other > 0 && other < b.video.duration) b.seek(other);
    }, [stop, liveRef]);

    const play = useCallback(async (aligned = false) => {
        const [a, b] = [leftRef.current, rightRef.current];
        if (!a || !b || loopRequest.current) return;
        a.video.pause();
        b.video.pause();
        a.setSpeed(speed);
        b.setSpeed(speed);
        setPlaying(true);
        const current = ++attempt.current;
        await Promise.all([ready(a.video), ready(b.video)]);
        if (current !== attempt.current) return;
        // Seulement maintenant : avant d'être chargées, les vidéos ne sont pas encore placées à leur départ.
        const place = aligned && liveRef.current ? placeAnywhere(liveRef.current, a.time(), b.video.duration) : placeAt(a.time());
        following.current = place !== null;
        offset.current = place?.offset ?? b.time() - a.time();

        if (filmA && filmB) {
            const shift = offset.current;
            interface Followed { pieces: Piece[] | null; whole: boolean; from: number; to: number }
            let followed: Followed | null = null;
            /** Calage suivi, et passage à jouer : une correction qui arrive pendant la lecture compte tout de suite. */
            const follow = (): Followed => {
                const next = { pieces: following.current ? liveRef.current : null, whole: whole.current };
                if (followed?.pieces === next.pieces && followed.whole === next.whole) return followed;
                const range = next.pieces && !next.whole ? commonRange(next.pieces, filmA.duration, filmB.duration) : { from: next.pieces ? 0 : Math.max(0, -shift), to: Infinity };
                return followed = { ...next, ...range };
            };
            const otherOf = (time: number) => {
                const { pieces } = follow();
                return pieces ? placeAnywhere(pieces, time, filmB.duration).time : time + shift;
            };
            const fits = (order: number) => {
                const [time, { from, to }] = [filmA.middle(order), follow()];
                const other = otherOf(time);
                return order < filmA.count && time >= from && time < to && other >= 0 && other < filmB.duration;
            };
            let known = { key: '', range: null as Followed | null, first: 0, last: 0 };
            /** Première et dernière image à jouer : tout, ou le passage répété d'un côté ou de l'autre. */
            const limits = () => {
                const [left, right, range] = [a.region(), b.region(), follow()];
                const key = left ? `${left.from} ${left.to}` : right ? `right ${right.from} ${right.to}` : '';
                if (key === known.key && range === known.range) return known;
                // Où reprendre quand l'une des deux est finie.
                const start = filmA.at(range.from + MIDDLE_OF_FIRST_FRAME);
                known = { key, range, first: start, last: filmA.count - 1 };
                if (left) {
                    known.first = filmA.at(left.from);
                    known.last = filmA.at(left.to);
                } else if (right) {
                    const [from, to] = [filmB.at(right.from), filmB.at(right.to)];
                    const inside = (order: number) => {
                        const other = filmB.at(otherOf(filmA.middle(order)));
                        return fits(order) && other >= from && other <= to;
                    };
                    let first = start;
                    while (first < filmA.count && !inside(first)) first++;
                    if (first < filmA.count) {
                        known.first = known.last = first;
                        while (known.last + 1 < filmA.count && inside(known.last + 1)) known.last++;
                    }
                }
                return known;
            };
            /** Prépare les paires suivantes, et dit combien sont déjà prêtes à la suite. */
            const prepare = (from: number): number => {
                const lefts: number[] = [];
                const rights = new Set<number>();
                const { first, last } = limits();
                let count = 0;
                let complete = true;
                for (let order = from; lefts.length < filmA.ahead && rights.size < filmB.ahead;) {
                    const other = filmB.at(otherOf(filmA.middle(order)));
                    lefts.push(order);
                    rights.add(other);
                    complete &&= Boolean(filmA.get(order) && filmB.get(other));
                    if (complete) count++;
                    order = order < last && fits(order + 1) ? order + 1 : first;
                    if (order === from) break;
                }
                filmA.want(lefts);
                filmB.want([...rights]);
                // Passage plus court que l'avance demandée : il est entièrement prêt.
                return complete ? Infinity : count;
            };
            while (prepare(filmA.at(a.time())) < READY) {
                await new Promise(resolve => setTimeout(resolve, 15));
                if (current !== attempt.current) return;
            }
            try {
                await a.video.play();
            } catch {
                // Lecture refusée sans un nouveau toucher : le bouton la relance.
                return current === attempt.current ? setPlaying(false) : undefined;
            }
            paired.current = true;
            let rate = a.video.playbackRate || speed;
            let waiting = false;
            let shown = [-1, -1];
            /** La vidéo de droite a fini le déplacement qu'on lui avait demandé : le suivant vient de l'utilisateur. */
            let settled = false;
            const show = () => {
                if (a !== leftRef.current || b !== rightRef.current) return stop();
                settled ||= !b.video.seeking;
                // Pause, ou déplacement à la main d'un seul côté : les deux s'arrêtent.
                if (a.video.paused || !b.video.paused || (settled && b.video.seeking)) return pause();
                loopRequest.current = requestAnimationFrame(show);
                if (a.video.seeking) return;
                const order = filmA.at(a.video.currentTime);
                const { first, last } = limits();
                if (order !== first && (order < first || order > last || !fits(order))) {
                    a.video.currentTime = filmA.middle(first);
                    return;
                }
                const count = prepare(order);
                const other = filmB.at(otherOf(filmA.middle(order)));
                const [image, drawing] = [filmA.get(order), filmB.get(other)];
                // Toujours les deux en même temps : s'il en manque une, la paire d'avant reste affichée.
                if (image && drawing && (order !== shown[0] || other !== shown[1])) {
                    b.present(drawing, filmB.middle(other));
                    a.present(image, filmA.middle(order));
                    shown = [order, other];
                }
                if (a.video.playbackRate) rate = a.video.playbackRate;
                if (!count) waiting = true;
                else if (count >= READY) waiting = false;
                a.video.playbackRate = waiting ? 0 : rate;
                b.video.playbackRate = rate;
            };
            return show();
        }

        // Ce navigateur ne sait pas sortir les images : ses deux lecteurs jouent, et on les garde calés.
        try {
            await Promise.all([a.video.play(), b.video.play()]);
        } catch {
            a.video.pause();
            b.video.pause();
            return setPlaying(false);
        }

        let previousA = a.video.currentTime;
        let previousB = b.video.currentTime;
        let waiting = false;
        let target = place?.time ?? 0;
        delays.current.forEach(delay => delay.stop());
        const [delayA, delayB] = delays.current = [watchDelay(a.video), watchDelay(b.video)];
        const follow = () => {
            if (a !== leftRef.current || b !== rightRef.current) return stop();
            // Pause demandée sur un seul côté : l'autre s'arrête aussi.
            if (a.video.paused || b.video.paused) return pause();
            loopRequest.current = requestAnimationFrame(follow);
            if (a.video.seeking || b.video.seeking) return;

            const pieces = following.current ? liveRef.current : null;
            const timeA = a.video.currentTime;
            const timeB = b.video.currentTime;
            // Lecture ralentie (onglet chargé) : on peut ne voir le retour au début qu'un peu plus tard.
            const wrapped = timeB < previousB && !waiting && (timeB < JUMP || (previousB > b.video.duration - 2 && timeB < 2));
            if (pieces) {
                // Fin d'une des vidéos, ou moment d'avant le début commun : les deux y retournent ensemble.
                const { from, to } = commonRange(pieces, a.video.duration, b.video.duration);
                // Les dessins ne sont pas toujours dans l'ordre : leur fin n'est pas forcément celle de l'animation.
                const restarted = wrapped && timeA >= pieces.at(-1)!.from;
                if (restarted || timeA < from - JUMP || timeA >= to) {
                    waiting = false;
                    b.video.playbackRate = a.video.playbackRate;
                    previousA = from + MIDDLE_OF_FIRST_FRAME;
                    previousB = placeFor(pieces, previousA).time;
                    offset.current = previousB - previousA;
                    a.video.currentTime = previousA;
                    b.video.currentTime = previousB;
                    return;
                }
                const place = placeFor(pieces, timeA);
                // Autre plan, ou dessins loin de là où la vidéo s'est arrêtée : on la replace. Sinon elle suit en douceur.
                const jumped = Math.abs(place.time - target - Math.max(0, timeA - previousA)) > RESEEK;
                const far = Math.abs(timeB - place.time) > RESEEK;
                target = place.time;
                offset.current = place.offset;
                if (wrapped || (far && (jumped || waiting || place.held))) {
                    b.video.currentTime = place.time;
                    previousA = timeA;
                    previousB = place.time;
                    waiting = place.held;
                    return;
                }
                waiting = place.held;
            }
            const drift = timeB - timeA - offset.current;
            const rate = a.video.playbackRate;
            if (Math.abs(drift) < JUMP) {
                b.video.playbackRate = pieces
                    ? paceTo(pieces, timeA - delayA!.value, timeB - delayB!.value, rate)
                    : followRate(rate, Math.abs(drift) < DRIFT ? 0 : drift);
            } else {
                b.video.playbackRate = rate;
                // Une vidéo est revenue en arrière (fin du clip, passage répété) : l'autre la suit.
                // Sinon l'une a pris du retard en chargeant, et c'est celle de devant qui recule.
                const followB = timeB < previousB || (timeA >= previousA && drift < 0);
                const nextA = followB ? timeB - offset.current : timeA;
                const nextB = followB ? timeB : timeA + offset.current;
                // Début commun, si l'une des deux n'a pas d'image à cet endroit.
                const missing = Math.max(0, -nextA, -nextB);
                if (nextA + missing !== timeA) a.video.currentTime = nextA + missing;
                if (nextB + missing !== timeB) b.video.currentTime = nextB + missing;
            }
            previousA = timeA;
            previousB = timeB;
        };
        loopRequest.current = requestAnimationFrame(follow);
    }, [speed, pause, stop, liveRef, placeAt, filmA, filmB]);

    /** Un côté déplacé à la main pendant qu'on préparait le départ : on ne lance plus. */
    const cancelStart = useCallback(() => {
        if (loopRequest.current) return;
        attempt.current++;
        setPlaying(false);
    }, []);

    const step = useCallback((direction: 1 | -1, repeated = false) => {
        const [a, b] = [leftRef.current, rightRef.current];
        if (!a || !b) return;
        pause();
        if (repeated && (a.video.seeking || b.video.seeking)) return;
        // Au bout du passage, on s'arrête : continuer d'un seul côté casserait le calage.
        const range = passage();
        const next = a.time() + direction * FRAME;
        if (!range || !a.canStep(direction) || (direction > 0 ? next >= range.to : next < range.from)) return;
        if (fixing && keptRef.current !== null) return a.step(direction);
        const aligned = placeAt(next) !== null;
        if (!aligned && !fixing && !b.canStep(direction)) return;
        a.step(direction);
        // D'après la vraie cadence de la vidéo, qui n'est pas toujours de 24 images par seconde.
        if (aligned) b.seek(within(placeAnywhere(liveRef.current!, a.time(), b.video.duration).time, b.video));
        else if (fixing) b.seek(within(a.time() + offset.current, b.video));
        else b.step(direction);
    }, [pause, passage, placeAt, liveRef, fixing]);

    /** Va à ce moment des deux côtés ; à gauche seulement, si chacun bouge seul. */
    const moveBoth = useCallback((time: number) => {
        const [a, b] = [leftRef.current, rightRef.current];
        if (!a || !b) return;
        pause();
        if (fixing && keptRef.current !== null) return a.seek(time);
        const other = placeAt(time)?.time ?? time + (fixing ? offset.current : b.time() - a.time());
        a.seek(time);
        b.seek(within(other, b.video));
    }, [pause, placeAt, fixing]);

    useEffect(() => {
        if (!linked && !withStill) return;
        const controller = new AbortController();
        const { signal } = controller;
        const clips: [number, number] = [first.id, second.id];
        // Calage déjà connu, ou vidéo trop lourde : on lit l'original. L'adresse diffère de celle
        // du lecteur de la page, sinon le navigateur fait attendre le deuxième chargement.
        const originals = [leftClip, rightClip].map(({ movingSrc }) => movingSrc && `${movingSrc}?compare`) as [string, string];
        const onProgress = (progress: MatchProgress) => {
            setBlocked(progress.blocked ? pair : '');
            showProgress(rootRef.current, progress);
        };
        const analysed = (result: MatchRecord): StoredMatch => {
            if (!signal.aborted) shareMatch(key, clips, result);
            return { result, checked: false, trial: null };
        };
        const search = async (): Promise<Omit<Search, 'pair'>> => {
            const stored = await storedMatch(key, clips, [first.movingSrc, withStill ? second.imageSrc : second.movingSrc]);
            signal.throwIfAborted();
            if (stored && 'still' in stored.result === withStill) return { found: stored, sources: originals };
            if (withStill) {
                const { source, ...still } = await matchStill(first.movingSrc, second.imageSrc, signal, onProgress);
                return { found: analysed({ still }), sources: first === leftClip ? [source, ''] : ['', source] };
            }
            const { pieces, fps, sources } = await matchClips(first.movingSrc, second.movingSrc, signal, onProgress);
            return { found: analysed(recordOf(pieces, fps)), sources };
        };
        search()
            .catch((): Omit<Search, 'pair'> | null => withStill ? { found: null, sources: [leftClip.movingSrc, rightClip.movingSrc] }
                : leftClip.isVideo && rightClip.isVideo ? { found: { result: { pieces: null }, checked: false, trial: null }, sources: originals } : null)
            .then(result => {
                if (signal.aborted) return;
                if (result) setSearch({ pair, ...result });
                else setUnreadable(pair);
            });
        return () => controller.abort();
    }, [linked, withStill, leftClip, rightClip, first, second, key, pair]);

    useEffect(() => {
        if (!toOpen) return;
        const controller = new AbortController();
        const giveUp = () => {
            if (controller.signal.aborted) return;
            attempt.current++;
            setPlaying(false);
            setOpened({ key: toOpen, films: null });
        };
        const opening = openFilms(toOpen.split(' '), [leftClip.movingSrc, rightClip.movingSrc], controller.signal, giveUp);
        void opening.then(films => { if (!controller.signal.aborted) setOpened({ key: toOpen, films }); });
        return () => {
            controller.abort();
            setOpened(null);
            void opening.then(films => films?.forEach(film => film?.close()));
        };
    }, [toOpen, leftClip.movingSrc, rightClip.movingSrc]);

    const showStill = () => {
        const player = leftRef.current ?? rightRef.current;
        if (!player || !still || still.time === null) return;
        player.video.pause();
        player.seek(still.time);
    };

    /** Les images d'un côté, numérotées. */
    const framesOf = (side: 0 | 1): Frames | null => {
        const [film, player] = [films?.[side], (side ? rightRef : leftRef).current];
        return film ?? (player && player.video.duration > 0 ? evenFrames(player.video.duration, fps?.[side] ?? 1 / FRAME) : null);
    };

    /** Dit si le calage est bon ; sinon, avec l'image où il s'est arrêté : pour savoir où regarder, et lui en reparler une fois corrigée. */
    const rate = (good: boolean) => {
        const [a, b, images, drawings] = [leftRef.current, rightRef.current, framesOf(0), framesOf(1)];
        // En pleine lecture, ou sans avoir bougé, l'image affichée ne dit rien.
        if (good || playing || !a || !b || !images || !drawings || images.at(a.time()) === images.at(openA)) return match.rate(good);
        const image = images.at(a.time());
        match.rate(false, { time: images.middle(image), frame: image + 1, drawing: drawings.at(b.time()) + 1 });
    };
    const openTool = () => {
        const [a, b] = [leftRef.current, rightRef.current];
        pause();
        if (a && b) offset.current = b.time() - a.time();
        if (a && b && liveRef.current) {
            const range = commonRange(liveRef.current, a.video.duration, b.video.duration);
            // Le calage est peut-être faux de peu : on garde de quoi chercher autour.
            const margin = Math.max(SEARCH_AROUND, (range.to - range.from) * 0.1);
            const [from, to] = [Math.max(0, range.from - margin), Math.min(a.video.duration, range.to + margin)];
            setScene(to - from < a.video.duration * SCENE_ONLY ? { from, to } : null);
        } else setScene(null);
        setWholeBar(false);
        setGoing(false);
        holdSide(null);
        setUnused(false);
        match.open();
    };
    /** « Not in the clip », pour des dessins qui ne servaient déjà nulle part. */
    const [unused, setUnused] = useState(false);
    /** Une image vient d'être vidée : le même bouton propose de vider tout son plan. */
    const [canEmptyShot, setCanEmptyShot] = useState(false);
    /** Les deux images affichées vont ensemble ; « none » : le côté qui n'a rien en face. */
    const choose = (none?: 'image' | 'shot' | 'drawings') => {
        const [a, b, images, drawings] = [leftRef.current, rightRef.current, framesOf(0), framesOf(1)];
        if (!a || !b || !images || !drawings) return;
        pause();
        let drawing = drawings.at(b.time());
        let image = images.at(a.time());
        setUnused(false);
        setCanEmptyShot(none === 'image');
        const last = toolRef.current?.state.fixed.fixes.at(-1);
        if (none === 'shot' && last) {
            // Le plan de l'image déjà vidée, même si la lecture s'est arrêtée plus loin.
            image = last.frame - 1;
            drawing = last.drawing - 1;
            a.seek(images.middle(image));
        } else if (none === 'drawings') {
            // Ces dessins se retirent de l'endroit où ils servent, le plus proche s'il y en a plusieurs.
            const pieces = liveRef.current ?? [];
            image = images.at(leftAt.current);
            const uses = Array.from({ length: pieces.length ? images.count : 0 }, (_, order) => order).filter(order => {
                const place = placeAnywhere(pieces, images.middle(order), b.video.duration);
                return !place.held && drawings.at(place.time) === drawing;
            });
            if (!uses.length) return setUnused(true);
            image = uses.reduce((best, order) => (Math.abs(order - image) < Math.abs(best - image) ? order : best));
            a.seek(images.middle(image));
        }
        const [time, other] = [images.middle(image), drawings.middle(drawing)];
        if (!none) offset.current = other - time;
        // Après la lecture, on revient sur ces deux images : elles restent prêtes, sinon on verrait un instant la dernière du passage.
        filmA?.pin(image);
        filmB?.pin(drawing);
        holdSide(null);
        setGoing(false);
        // Le bouton touché va devenir « Send it » : la barre d'espace doit revoir le résultat, pas l'envoyer.
        areaRef.current?.focus({ preventScroll: true });
        toolRef.current?.choose({ time, other, frame: image + 1, drawing: drawing + 1 }, { from: images.start(image), to: images.start(image + 1) }, none ? (none === 'drawings' ? 'dropped' : none) : null);
    };
    /** Image de l'animation affichée quand il a choisi un côté : on y revient avec « Back ». */
    const leftAt = useRef(0);
    /** Le côté dont il est parti la dernière fois. */
    const lastSide = useRef<0 | 1>(0);
    const pickSide = (side: 0 | 1) => {
        const a = leftRef.current;
        if (!a) return;
        pause();
        setUnused(false);
        leftAt.current = a.time();
        lastSide.current = side;
        holdSide(side);
        // Le bouton touché disparaît : le clavier reste dans l'outil.
        areaRef.current?.focus({ preventScroll: true });
    };
    const back = () => {
        pause();
        setUnused(false);
        holdSide(null);
        // S'il avait déjà corrigé une autre image, il revient au choix de la suivante.
        setGoing(true);
        moveBoth(leftAt.current);
    };
    const moveDrawing = (order: number) => {
        const [b, drawings] = [rightRef.current, framesOf(1)];
        if (!b || !drawings) return;
        pause();
        setUnused(false);
        b.seek(drawings.middle(order));
    };
    const stepDrawing = (direction: 1 | -1, repeated: boolean) => {
        const [b, drawings] = [rightRef.current, framesOf(1)];
        if (!b || !drawings || (repeated && b.video.seeking)) return;
        const next = drawings.at(b.time()) + direction;
        if (next >= 0 && next < drawings.count) moveDrawing(next);
    };
    /** Choix déjà revu : le suivant se vérifie depuis le début de son plan. */
    const replayed = useRef<SentFix | undefined>(undefined);
    /** Passage à revoir ; à sa fin, la lecture s'arrête et revient sur l'image choisie (« back »). */
    const replay = useRef<{ from: number; to: number; back: number } | null>(null);
    /** Le résultat ne va pas : on l'annule, et l'on cherche encore à partir de la même paire. */
    const retry = () => {
        const [a, b, tool] = [leftRef.current, rightRef.current, toolRef.current];
        const last = tool?.state.fixed.fixes.at(-1);
        if (!a || !b || !last) return;
        pause();
        setCanEmptyShot(false);
        tool!.undo();
        holdSide(lastSide.current);
        a.seek(last.time);
        b.seek(last.other);
    };
    const another = () => {
        pause();
        replay.current = null;
        setCanEmptyShot(false);
        setGoing(true);
        // Le bouton touché disparaît : le clavier reste dans l'outil.
        areaRef.current?.focus({ preventScroll: true });
    };
    const undoLast = () => {
        const [a, tool] = [leftRef.current, toolRef.current];
        const last = tool?.state.fixed.fixes.at(-1);
        if (!a || !tool) return;
        tool.undo();
        // On revoit l'image dont le choix vient d'être annulé.
        moveBoth(last?.time ?? a.time());
    };
    /** Revient d'une étape. */
    const undo = () => {
        if (keptRef.current !== null) back();
        else if (toolRef.current?.state.unsent) (going ? undoLast : retry)();
    };
    /** Un côté est figé : seul l'autre joue. */
    const playAlone = (side: 0 | 1) => {
        const player = (side ? rightRef : leftRef).current;
        if (!player) return;
        alone.current = true;
        setPlaying(true);
        player.setSpeed(speed);
        player.video.play().catch(pause);
    };
    const togglePlay = () => {
        if (playing) return pause();
        if (fixing && keptRef.current !== null) return playAlone(keptRef.current ? 0 : 1);
        const [tool, a] = [toolRef.current, leftRef.current];
        const last = tool?.state.fixed.fixes.at(-1);
        if (fixing && kept === null && !going && tool && a) {
            const isNew = last && last !== replayed.current;
            if (isNew) {
                const shot = tool.shot;
                replayed.current = last;
                // Un plan très court passerait trop vite pour être jugé : on montre aussi ce qui l'entoure.
                replay.current = shot && {
                    from: Math.max(0, Math.min(Math.max(shot.from, last.time - BEFORE), last.time - AROUND)),
                    to: Math.min(a.video.duration, Math.max(shot.to, last.time + AROUND)),
                    back: last.time,
                };
            }
            const { from = 0, to = 0, back = 0 } = replay.current ?? {};
            // Revenu sur l'image choisie, on revoit le passage ; parti d'ailleurs, on ne s'y arrête plus.
            if (replay.current && (isNew || Math.abs(a.time() - back) < FRAME)) moveBoth(from + MIDDLE_OF_FIRST_FRAME);
            else if (a.time() < from || a.time() >= to) replay.current = null;
        } else replay.current = null;
        void play();
    };

    // Une seconde de lecture du résultat complet : il a été vu, on peut l'envoyer.
    const watching = fixing && kept === null && playing && state !== null && state.unsent && !state.seen && !isPending(state);
    useEffect(() => {
        if (!watching) return;
        let quarters = 0;
        const timer = setInterval(() => {
            // Les images qui se préparent encore ne comptent pas.
            if (loopRequest.current && ++quarters === 4) toolRef.current?.watched();
        }, 250);
        return () => clearInterval(timer);
    }, [watching, toolRef]);

    // Le plan corrigé est fini : on revient sur les deux images choisies.
    useEffect(() => {
        if (!fixing || !playing) return;
        // Au départ, la vidéo peut encore annoncer l'endroit d'où elle vient.
        let began = false;
        const timer = setInterval(() => {
            const [a, part] = [leftRef.current, replay.current];
            if (!a || !loopRequest.current || !part) return;
            // Un peu avant la fin : au bout de la vidéo, la lecture s'arrêterait d'elle-même, ou repartirait du début.
            const isOver = a.time() >= part.to - 2 * FRAME;
            began ||= !isOver;
            if (!began || !isOver) return;
            toolRef.current?.watched();
            moveBoth(part.back);
        }, 30);
        return () => clearInterval(timer);
    }, [fixing, playing, moveBoth, toolRef]);

    // Le calage a changé, ou la correction est finie : le dessin affiché suit, et on revient dans le passage à comparer.
    const shownPieces = useRef(pieces);
    useEffect(() => {
        const range = passage();
        const [a, b] = [leftRef.current, rightRef.current];
        const changed = shownPieces.current !== pieces;
        shownPieces.current = pieces;
        if (!range || !a || !b || !liveRef.current || loopRequest.current || (fixing && keptRef.current !== null) || !(changed || locked)) return;
        const time = a.time();
        const inside = time >= range.from && time < range.to ? time : range.from + MIDDLE_OF_FIRST_FRAME;
        if (inside !== time) a.seek(inside);
        const place = placeAnywhere(liveRef.current, inside, b.video.duration);
        if (!place.held) b.seek(within(place.time, b.video));
    }, [pieces, liveRef, locked, fixing, passage]);

    /** Images de l'animation restées sans dessin après le dernier choix, comptées à partir de 1. */
    const emptied = (): [number, number] | null => {
        const last = state?.fixed.fixes.at(-1);
        const images = framesOf(0);
        if (!last?.none || !images || !pieces) return null;
        const before = pieces.findLast(({ from }) => from <= last.time);
        const after = pieces.find(({ from }) => from > last.time);
        return [images.at((before?.to ?? 0) + MIDDLE_OF_FIRST_FRAME) + 1, after ? images.at(after.from - MIDDLE_OF_FIRST_FRAME) + 1 : images.count];
    };

    /** Garde l'image affichée : c'est celle de ce dessin fixe. */
    const keepFrame = async () => {
        const [side, player] = leftRef.current ? [0 as const, leftRef.current] : [1 as const, rightRef.current];
        const images = framesOf(side);
        if (!player || !images || !still) return;
        player.video.pause();
        const image = images.at(player.time());
        const time = images.middle(image);
        const picture = player.screen.querySelector<HTMLCanvasElement | HTMLVideoElement>('canvas, video');
        const [width, height] = !picture ? [0, 0] : picture instanceof HTMLVideoElement ? [picture.videoWidth, picture.videoHeight] : [picture.width, picture.height];
        // Sans accès à l'image, le dessin est montré en entier.
        const framing = picture && await frameStill(picture, width, height, second.imageSrc).catch(() => null);
        match.keepStill({ fixes: [{ time, other: 0, frame: image + 1, drawing: 1 }], result: { still: { ...still, time, sure: true, framing } } });
    };

    const restart = () => {
        const [a, b] = [leftRef.current, rightRef.current];
        if (!a || !b) return;
        pause();
        // Un côté a pu être lancé seul : sans l'arrêter, il repartirait aussitôt de travers.
        a.video.pause();
        b.video.pause();
        // Calage trouvé : on revient toujours au premier plan commun, même si un côté a été déplacé.
        if (liveRef.current) {
            const time = commonRange(liveRef.current, a.video.duration, b.video.duration).from + MIDDLE_OF_FIRST_FRAME;
            a.seek(time);
            b.seek(placeFor(liveRef.current, time).time);
            return;
        }
        const [timeA, timeB] = [a.time(), b.time()];
        const back = Math.min(timeA, timeB) - MIDDLE_OF_FIRST_FRAME;
        a.seek(timeA - back);
        b.seek(timeB - back);
    };

    const changeSpeed = (value: number) => {
        setSpeed(value);
        leftRef.current?.setSpeed(value);
        rightRef.current?.setSpeed(value);
    };

    /** Montre entièrement l'une des deux versions, puis l'autre. */
    const swap = useCallback(() => {
        const input = cutRef.current;
        if (!input) return;
        const next = Number(input.value) >= 50 ? 0 : 100;
        input.value = String(next);
        moveCut(stageRef.current, next);
    }, []);

    useEffect(() => {
        if (!stacked) return;
        const onKey = (event: KeyboardEvent) => {
            if (event.key.toLowerCase() === 'x' && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey) swap();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [stacked, swap]);

    // Au clavier, les flèches et la barre d'espace pilotent les deux côtés ou, pendant une correction, celui que l'on cherche.
    const keys = useRef({ step, stepDrawing, togglePlay, undo });
    useEffect(() => { keys.current = { step, stepDrawing, togglePlay, undo }; });
    useEffect(() => {
        if (!linked) return;
        const onKey = (event: KeyboardEvent) => {
            const element = event.target as HTMLElement;
            // La fenêtre de la vidéo à partager garde le clavier pour elle.
            if (element.closest('dialog[aria-label="Comparison video"]')) return;
            const undoing = fixing && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z';
            if (!undoing && (event.ctrlKey || event.metaKey || event.altKey)) return;
            const forward = event.key === 'ArrowRight' || event.key === '.';
            const backward = event.key === 'ArrowLeft' || event.key === ',';
            const space = event.key === ' ' && !element.closest('button, a');
            if (!forward && !backward && !space && !undoing) return;
            event.preventDefault();
            event.stopImmediatePropagation();
            if (undoing) keys.current.undo();
            else if (space) { if (!event.repeat) keys.current.togglePlay(); }
            else if (fixing && keptRef.current === 0) keys.current.stepDrawing(forward ? 1 : -1, event.repeat);
            else keys.current.step(forward ? 1 : -1, event.repeat);
        };
        window.addEventListener('keydown', onKey, { capture: true });
        return () => window.removeEventListener('keydown', onKey, { capture: true });
    }, [linked, fixing]);

    // Le résultat est prêt : il se joue tout seul, une fois.
    const isResult = fixing && kept === null && (state?.step === 'done' || state?.step === 'around') && state.unsent && !state.seen;
    const choice = state?.fixed.fixes.at(-1);
    useEffect(() => {
        if (isResult && choice && choice !== replayed.current && !loopRequest.current) keys.current.togglePlay();
    }, [isResult, choice]);

    // Le bouton qui ouvre l'outil disparaît avec sa question : au clavier, on continue depuis ce qui les remplace.
    const areaRef = useRef<HTMLDivElement>(null);
    const wasFixing = useRef(fixing);
    useEffect(() => {
        if (wasFixing.current !== fixing) areaRef.current?.focus({ preventScroll: true });
        wasFixing.current = fixing;
    }, [fixing]);

    const pick = (select: (version: ClipVersion) => void, side: Wipe) => (version: ClipVersion) => {
        pause();
        if (version !== leftClip && version !== rightClip) side.copy(1);
        setAsked(0);
        select(version);
    };

    // Une fois calées, les barres du bas pilotent les deux vidéos. Sans calage sûr, chacune garde ses commandes, sauf sur
    // téléphone, où l'outil suffit. Pendant une correction, tout se passe dans l'outil (voir fix-sync.tsx).
    const bare = linked && (stacked || fixing || (phone && (searching || status === 'lost')) || (!searching && locked));
    /** Sur téléphone, les deux vidéos et leurs commandes tiennent sur un écran. */
    const compact = phone && bare && !fixing;
    // Une image fixe passe au-dessus : les commandes de la vidéo, dessous, restent entières.
    const leftOnTop = !isPlayable(leftClip) && isPlayable(rightClip);
    // Avec un calage trouvé, ou quand un côté n'a plus ses commandes, lecture et pause valent pour
    // les deux. Sans calage sûr, chacun reste seul, pour les caler à la main.
    const together: Together | undefined = linked && !searching && (bare || pieces !== null)
        ? { playing, speed, play: aligned => (fixing ? togglePlay() : void play(aligned)), pause, setSpeed: changeSpeed }
        : undefined;
    const views = [
        { label: 'Side by side', icon: Columns2, value: false },
        { label: 'One screen', icon: Layers2, value: true },
    ];
    const timeline = <SharedTimeline player={leftRef} range={passage} onMove={moveBoth} />;
    const isDrawn = Boolean(rightClip.stage && !leftClip.stage);
    const rightTitle = isDrawn && rightClip.stage === 'Color' ? 'Color' : right.title;
    const phase = fixing && linked && state ? phaseOf(state, kept, going) : null;
    /** Quelque chose est à toucher ou à lire sous les vidéos ; ensuite, elles reprennent cette place. */
    const choosing = phase === 'pick' || phase === 'find';
    /** Ce qui est sous chaque vidéo pendant une correction. */
    const footOf = (side: 0 | 1) => (!choosing ? undefined : phase === 'pick' ? <PickSide side={side} drawn={isDrawn} isEmpty={side ? isEmpty : undefined} onPick={() => pickSide(side)} /> : phase === 'find' && kept === side ? <StaysStill /> : null);
    const sceneFrames = scene && (() => {
        const images = filmA ?? (fps && evenFrames(scene.to, fps[0]));
        return images ? [images.at(scene.from), images.at(scene.to - MIDDLE_OF_FIRST_FRAME)] as [number, number] : null;
    })();
    const part = wholeBar ? null : sceneFrames;
    const changeBar = (whole: boolean) => {
        const time = leftRef.current?.time() ?? 0;
        // Ailleurs dans le clip : on revient au début de la scène.
        if (!whole && scene && (time < scene.from || time >= scene.to)) moveBoth(scene.from + MIDDLE_OF_FIRST_FRAME);
        setWholeBar(whole);
    };
    const fixBar = phase === 'find' && kept === 0 ? (
        <FilmBar key="right" player={rightRef} frames={() => framesOf(1)} images={state?.images?.[1]} label={isDrawn ? 'Moves the drawings' : 'Moves the other one'} onMove={moveDrawing} onStep={stepDrawing}
            count={<FrameCount player={rightRef} film={filmB ?? undefined} fps={fps?.[1]} />} />
    ) : (
        <FilmBar key="left" player={leftRef} frames={() => framesOf(0)} images={state?.images?.[0]} label={phase === 'pick' ? 'Moves both' : isDrawn ? 'Moves the animation' : 'Moves the other one'}
            part={part} onLeave={() => setWholeBar(true)} extra={scene && <WholeClip whole={wholeBar} onChange={changeBar} />}
            onMove={order => { const images = framesOf(0); if (images) moveBoth(images.middle(order)); }} onStep={step}
            count={<FrameCount player={leftRef} film={filmA ?? undefined} fps={fps?.[0]} />} />
    );
    const sides = { searching, stacked, bare, fixing, together, fit, onMove: cancelStart };
    const settings = (
        <div className={`min-w-0 flex flex-wrap items-center gap-2 lg:justify-center lg:gap-x-5 ${fixing && linked ? 'hidden' : ''}`}>
            <div role="group" aria-label="View" className="flex h-10 p-1 rounded-full bg-surface-muted border border-border">
                {views.map(({ label, icon: Icon, value }) => (
                    <button key={label} type="button" aria-pressed={overlaid === value} onClick={() => { moveCut(stageRef.current, 50); setStacked(value); }} className={`flex items-center gap-2 px-2.5 min-[24.25rem]:px-3 sm:px-4 rounded-full text-sm font-semibold whitespace-nowrap touch-manipulation transition-colors duration-200 ${overlaid === value ? 'bg-white/15 text-foreground' : 'text-muted-foreground hover:text-foreground'}`}>
                        <Icon size={16} aria-hidden="true" className="max-[24rem]:hidden" />
                        {label}
                    </button>
                ))}
            </div>
            {pieces && hasExtra(pieces) && (
                <label className="max-sm:order-last max-sm:w-full flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground cursor-pointer touch-manipulation">
                    <input type="checkbox" checked={gray} onChange={event => changeGray(event.target.checked)} className="w-4 h-4 accent-white" />
                    Black and white when there is no drawing
                </label>
            )}
            {linked && !searching && pieces && filmA && filmB && rightClip.stage && !leftClip.stage && (
                <CompareVideo
                    key={pair}
                    finished={filmA}
                    drawings={filmB}
                    pieces={pieces}
                    fileName={`sakugaa-${leftClip.id}-comparison.mp4`}
                    onStart={pause}
                    onClose={() => {
                        // Les images gardées ont changé : chaque lecteur redessine la sienne.
                        for (const player of [leftRef.current, rightRef.current]) player?.seek(player.time());
                    }}
                />
            )}
        </div>
    );
    const switchRow = (
        <div className={`w-full max-w-[min(100%,124vh)] mx-auto flex items-center justify-center gap-4 ${compact ? '' : 'mt-3 mb-auto'}`}>
            {linked && !fixing && <div className="flex-1 min-w-0">{timeline}</div>}
            <button type="button" onClick={swap} title="Switch between both versions (x)" className="btn-smooth shrink-0 flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold bg-foreground text-background hover:bg-white">
                <ArrowLeftRight size={16} aria-hidden="true" />
                Switch
            </button>
        </div>
    );
    const others = compact && !stacked ? [{ side: left, clip: leftClip, select: setLeftClip, wipe: wipeA }, { side: right, clip: rightClip, select: setRightClip, wipe: wipeB }].filter(({ side }) => side.versions.length > 1) : [];

    return (<>
        <div ref={rootRef} className="flex-1 min-h-0 flex flex-col">
            {bar && createPortal(settings, bar)}
            {phase && <FixStepTitle phase={phase} still={kept} drawn={isDrawn} />}
            <div ref={stageRef} className={(fixing && linked) || compact ? `fit-stage ${stacked ? 'fit-one' : ''} ${fixing ? `fix-stage ${choosing ? '[--foot:2.75rem] [--title:var(--foot)] lg:[--foot:3rem] lg:[--title:5rem] [@media(max-height:30rem)]:[--foot:2.375rem]' : 'lg:[--title:2rem]'}` : '[--title:1.5rem]'}`
                : stacked ? `grid grid-cols-1 w-full max-w-[min(100%,124vh)] mx-auto mt-auto ${searching ? 'mb-auto' : ''}`
                    : `grid grid-cols-1 lg:grid-cols-2 my-auto ${bare ? 'gap-3 w-full max-w-[max(56rem,(100dvh-20.5rem)*32/9)] mx-auto' : 'gap-6'}`}>
                <Side {...sides} foot={footOf(0)} title={left.title} versions={left.versions} selected={leftClip} playable={isPlayable(leftClip)} onSelect={pick(setLeftClip, wipeA)} wipe={wipeA} playerRef={leftRef} src={leftSrc} film={filmA ?? undefined} fps={fps?.[0]} startTime={openA} clip={stacked && leftOnTop ? LEFT_OF_CUT : undefined} />
                <Side {...sides} foot={footOf(1)} title={rightTitle} versions={right.versions} selected={rightClip} playable={isPlayable(rightClip)} onSelect={pick(setRightClip, wipeB)} wipe={wipeB} playerRef={rightRef} src={rightSrc} film={filmB ?? undefined} fps={fps?.[1]} startTime={openB} clip={stacked && !leftOnTop ? RIGHT_OF_CUT : undefined} isEmpty={isEmpty} note={pieces && <NoMatchNote left={leftRef} placeAt={placeAt} silent={stacked} gray={gray} />} />
                {stacked && !searching && (
                    <div className="relative z-[2] self-start [grid-area:1/1] aspect-video">
                        <Reveal box={stageRef} input={cutRef} left={left.title} right={rightTitle} />
                    </div>
                )}
            </div>
            {stacked && !searching && !compact && switchRow}

            {/* Un dessin fixe n'a pas de commandes à garder sous la main : sur téléphone, rien ne passe par-dessus lui. */}
            <div ref={areaRef} tabIndex={-1} className={`${fixing && linked ? 'mt-2 lg:mt-3' : compact ? 'fit-bars mt-2' : linked || searching ? 'sticky bottom-0 z-10 mt-6' : 'mt-3 lg:sticky lg:bottom-0 lg:z-10 lg:mt-6'} flex flex-col items-center gap-2 !outline-none`}>
                {!linked && !searching && !fixing && (
                    <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
                        <p role="status" className="px-3 py-1 rounded-full bg-black/70 text-sm text-center text-muted-foreground">
                            {still?.time != null ? (still.sure ? 'This is the matching frame.' : 'This is the closest frame we found.')
                                : leftClip.movingSrc && rightClip.movingSrc ? 'Your browser can\'t line up this GIF with the video.'
                                    : withStill ? 'We couldn\'t find this drawing in the video.' : 'Both are still images, so there is nothing to play.'}
                        </p>
                        {still?.time != null && (
                            <button type="button" onClick={showStill} className="btn-smooth inline-flex items-center gap-2 h-10 px-4 rounded-full border border-white/15 bg-surface-muted text-sm font-semibold text-foreground hover:border-white/35 touch-manipulation">
                                <RotateCcw size={16} aria-hidden="true" />
                                Back to this frame
                            </button>
                        )}
                    </div>
                )}
                {linked && <p role="status" className="sr-only">{!searching && pieces && 'Matching frames found.'}</p>}
                {searching && blocked === pair && (
                    <div className="w-full max-w-md px-5 py-4 rounded-2xl bg-surface-muted border border-white/15 shadow-[0_8px_30px_rgba(0,0,0,0.6)] text-center">
                        <button type="button" onClick={() => { unlockVideos(); setBlocked(''); }} className="btn-smooth inline-flex items-center gap-2 px-6 py-3 rounded-full bg-foreground text-background text-sm font-semibold hover:bg-white touch-manipulation">
                            <Play size={16} className="fill-current" aria-hidden="true" />
                            Start comparing
                        </button>
                        <p className="mt-2 text-xs text-muted-foreground">Your phone paused the videos, often because of Low Power Mode.</p>
                    </div>
                )}
                {searching && <div className={blocked === pair ? 'hidden' : 'contents'}><MatchProgressBar key={pair} /></div>}
                {compact && stacked && !searching && switchRow}
                {bare && !stacked && !searching && !fixing && (
                    <div className="w-full max-w-md px-5 py-1 rounded-full bg-surface-muted border border-white/15">{timeline}</div>
                )}
                {linked && !searching && !fixing && (
                    <div role="group" aria-label="Both videos" className="flex items-center min-[24.25rem]:gap-1 p-1 min-[24.25rem]:p-1.5 rounded-full bg-surface-muted border border-white/15 shadow-[0_8px_30px_rgba(0,0,0,0.6)]">
                        <span className="hidden sm:block pl-3 pr-1 text-sm font-semibold text-foreground">Both</span>
                        <HoldButton className={iconButton} onStep={repeated => step(-1, repeated)} aria-label="Previous frame on both" title="Previous frame on both (←)">
                            <ChevronLeft size={22} aria-hidden="true" />
                        </HoldButton>
                        <button
                            type="button"
                            onClick={togglePlay}
                            aria-label={playing ? 'Pause both' : 'Play both'}
                            title="Play or pause both (space)"
                            className="btn-smooth w-10 h-10 shrink-0 flex items-center justify-center rounded-full bg-foreground text-background touch-manipulation"
                        >
                            {playing ? <Pause size={18} className="fill-current" aria-hidden="true" /> : <Play size={18} className="fill-current" aria-hidden="true" />}
                        </button>
                        <HoldButton className={iconButton} onStep={repeated => step(1, repeated)} aria-label="Next frame on both" title="Next frame on both (→)">
                            <ChevronRight size={22} aria-hidden="true" />
                        </HoldButton>
                        <SpeedPicker speed={speed} onChange={changeSpeed} className="min-[24.25rem]:mx-1" />
                        <button type="button" onClick={restart} className={iconButton} aria-label="Back to the start" title="Back to the start, with both sides lined up">
                            <RotateCcw size={18} aria-hidden="true" />
                        </button>
                    </div>
                )}
                {fixing && state ? (
                    <FixSync
                        state={state}
                        phase={phaseOf(state, kept, going)}
                        still={kept}
                        drawn={isDrawn}
                        playing={playing}
                        bar={fixBar}
                        unused={unused}
                        emptied={emptied}
                        onPlay={togglePlay}
                        onCancel={match.cancel}
                        onBack={back}
                        onMatch={() => choose()}
                        onNone={pieces && (() => choose(kept ? 'drawings' : 'image'))}
                        onShot={canEmptyShot ? () => choose('shot') : null}
                        onRetry={retry}
                        onAnother={another}
                        onUndo={undoLast}
                        onSend={match.send}
                    />
                ) : fixing ? (
                    <div role="status" className={line}>
                        Go to the right frame, then keep it.
                        <button type="button" onClick={() => void keepFrame()} className={small}>Keep this frame</button>
                        <button type="button" onClick={match.cancel} className={small}>Cancel</button>
                    </div>
                ) : searching ? null : status ? (
                    <MatchQuestion status={status} said={said} still={withStill} onRate={rate} onFix={openTool} onRemove={match.remove} />
                ) : linked && !pieces && !match.reviewing && <p role="status" className={line}>No sure match. Line up both sides by hand.</p>}
            </div>
        </div>
        {/* Sur téléphone, les autres versions sont sous l'écran : leur titre dépasse, pour qu'on descende les voir. */}
        {others.length > 0 && (
            <div className="shrink-0 h-9">
                <div className="space-y-4 py-3">
                    {others.map(({ side, clip, select, wipe }) => (
                        <div key={side.title}>
                            <h3 className="text-sm font-bold text-foreground">Other versions: <span className="font-normal text-muted-foreground">{side.title}</span></h3>
                            <VersionList versions={side.versions} selected={clip} onSelect={pick(select, wipe)} />
                        </div>
                    ))}
                </div>
            </div>
        )}
    </>);
}
