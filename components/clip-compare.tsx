"use client";

import { ArrowLeftRight, ChevronLeft, ChevronRight, Columns2, Layers2, Pause, Play, RotateCcw } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode, type RefObject } from "react";
import { ClipPlayer, iconButton, SpeedPicker, type ClipPlayerHandle, type Together } from "@/components/clip-player";
import { LEFT_OF_CUT, moveCut, Reveal, RIGHT_OF_CUT } from "@/components/reveal";
import { SharedTimeline } from "@/components/shared-timeline";
import { HoldButton } from "@/components/hold-button";
import { caption, Thumbnail, thumbnailClass } from "@/components/clip-thumbnail";
import { NoMatchNote } from "@/components/no-match-note";
import { CompareVideo } from "@/components/compare-video";
import { SideBar, type Moving } from "@/components/fix-sync";
import { FrameCount } from "@/components/frame-count";
import { MatchOpinion, type Correction } from "@/components/match-opinion";
import { MatchQuestion } from "@/components/match-question";
import { MatchPreview, MatchProgressBar, showProgress } from "@/components/match-progress";
import { matchClips, matchStill, unlockVideos, type FoundStill, type Match } from "@/lib/align";
import { MAX_FIXES, pairKey, recordOf, type SentFix } from "@/lib/match-record";
import { readFixes, saveFixes, shareMatch, storedMatch } from "@/lib/match-store";
import { applyFixes, commonRange, followRate, hasExtra, paceTo, placeFor, RESEEK, watchDelay } from "@/lib/pieces";
import type { FrameReader } from "@/lib/frame-reader";
import { openFilms } from "@/lib/films";
import { poseAround, shotAround } from "@/lib/shot-around";
import type { ClipVersion } from "@/app/type/sakugabooru";

const FRAME = 1001 / 24000;
const MIDDLE_OF_FIRST_FRAME = FRAME / 2;
/** Écart toléré pendant la lecture, en secondes, avant de rattraper en douceur. */
const DRIFT = 0.006;
/** Au-delà, une vidéo a sauté ou s'est arrêtée pour charger : on la replace. */
const JUMP = 0.25;
/** Images prêtes avant de lancer, ou de reprendre après une attente. */
const READY = 6;
/** Plus d'une image d'écart avec le calage trouvé : quelqu'un a déplacé un côté à la main. */
const BY_HAND = 0.06;

/** Temps sans lecture ni geste avant de vérifier un calage en silence. */
const CHECK_AFTER_MS = 4000;

const GRAY_KEY = 'sakugaa:compare-gray';
/** Choix gardé d'une visite à l'autre ; noir et blanc au départ. */
const NO_FIXES: SentFix[] = [];
/** Corrections proposées, passées par le lien (« &fix=moment:moment,... ») pour les vérifier depuis /admin. */
function fixesInLink(): SentFix[] {
    return (new URLSearchParams(window.location.search).get('fix') ?? '').split(',').flatMap(pair => {
        const [time, other, from, to, alone] = pair.split(':').map(Number);
        if (!Number.isFinite(time) || !Number.isFinite(other)) return [];
        const part = Number.isFinite(from) && Number.isFinite(to) && { [alone ? 'pose' : 'none']: { from: from!, to: to! } };
        return [{ time: time!, other: other!, frame: 1, drawing: 1, ...part }];
    });
}

/** Corriger le calage soi-même : caché tant que ce n'est pas assez simple. En attendant, on signale l'image fausse. */
const SELF_FIX: boolean = false;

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
    /** Côté à déplacer pendant une correction. */
    highlighted?: boolean;
    /** Barre de correction de ce côté, sous la vidéo. */
    bar?: ReactNode;
    isEmpty?: () => boolean;
    /** Pendant une correction, toucher la vidéo la choisit au lieu de lancer la lecture. */
    onPick?: (() => void) | undefined;
    together?: Together | undefined;
    onMove: () => void;
}

const SCREEN = 16 / 9;
/** Agrandit la feuille pour que sa partie filmée remplisse l'image de la vidéo. */
function fitStill({ framing, ratio, sheet }: FoundStill): CSSProperties | undefined {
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

function Side({ title, versions, selected, playable, onSelect, playerRef, searching, src, film, startTime, fps, stacked, bare, clip, fit, note, highlighted, bar, isEmpty, together, onMove, onPick }: SideProps) {
    return (
        <section className={`min-w-0 ${stacked ? '[grid-area:1/1]' : ''}`} style={clip ? { clipPath: clip, zIndex: 1 } : undefined}>
            <h3 className={stacked ? 'sr-only' : 'flex items-baseline gap-2 mb-2 font-bold text-foreground'}>
                <span className="shrink-0">{title}</span>
                <span className="min-w-0 text-sm font-normal text-muted-foreground truncate">{caption(selected) !== title && caption(selected)}</span>
                {bare && playable && !searching && <FrameCount player={playerRef} film={film} fps={fps} isEmpty={isEmpty} />}
            </h3>
            <div className={`relative rounded-2xl overflow-hidden border ${highlighted ? 'border-white ring-2 ring-white' : 'border-border'} ${playable || stacked ? 'bg-black' : ''}`}>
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
                        together={together && onPick ? { ...together, play: onPick } : together}
                        onMove={onMove}
                    />
                ) : (
                    <a href={selected.imageSrc} target="_blank" rel="noopener noreferrer" title="Open the full image" className="relative block aspect-video overflow-hidden">
                        <img src={selected.imageSrc} alt={`${selected.title}, ${caption(selected)}`} className="block w-full aspect-video object-contain" style={stacked ? fit : undefined} />
                    </a>
                )}
                {note}
            </div>
            {bar}
            {!stacked && !bar && <VersionList versions={versions} selected={selected} onSelect={onSelect} className={bare ? 'hidden lg:flex' : 'flex'} />}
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
    left: { title: string; versions: ClipVersion[]; initial: ClipVersion };
    right: { title: string; versions: ClipVersion[]; initial: ClipVersion };
}

/**
 * Deux versions côte à côte. Chaque lecteur garde ses commandes, pour caler les deux
 * côtés sur la même image ; la barre commune les pilote ensuite en gardant ce calage.
 */
export function ClipCompare({ left, right }: ClipCompareProps) {
    const leftRef = useRef<ClipPlayerHandle>(null);
    const rightRef = useRef<ClipPlayerHandle>(null);
    const [leftClip, setLeftClip] = useState(left.initial);
    const [rightClip, setRightClip] = useState(right.initial);
    const [stacked, setStacked] = useState(false);
    const stageRef = useRef<HTMLDivElement>(null);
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

    /** Calage trouvé tout seul pour ces deux vidéos ; pieces null quand rien n'est sûr. */
    const [match, setMatch] = useState<({ pair: string } & Match) | null>(null);
    /** Paire bloquée par l'iPhone en attendant un toucher. */
    const [blocked, setBlocked] = useState('');
    /** Paire dont le calage reste à vérifier en silence. */
    const [toCheck, setToCheck] = useState('');
    const phone = usePhone();
    const rootRef = useRef<HTMLDivElement>(null);
    const pair = `${leftClip.movingSrc} ${rightClip.movingSrc}`;
    /** Paire avec un GIF que ce navigateur ne sait pas lire comme une vidéo : il reste une image. */
    const [unreadable, setUnreadable] = useState('');
    const linked = Boolean(leftClip.movingSrc && rightClip.movingSrc) && unreadable !== pair;
    /** Une vidéo d'un côté, un dessin fixe de l'autre. */
    const withStill = Boolean(leftClip.movingSrc) !== Boolean(rightClip.movingSrc);
    const stillPair = `${leftClip.id} ${rightClip.id}`;
    const [stillMatch, setStillMatch] = useState<{ pair: string; result: FoundStill | null } | null>(null);
    const stillFound = withStill && stillMatch?.pair === stillPair ? stillMatch : null;
    const still = stillFound?.result ?? null;
    const fit = still ? fitStill(still) : undefined;
    const isPlayable = (clip: ClipVersion) => clip.isVideo || linked || (withStill && Boolean(clip.movingSrc) && Boolean(!stillFound || still));
    const found: Match | null = match?.pair === pair ? match : null;
    /** Corrections à la main : celles du lien (depuis /admin), sinon celles gardées par ce visiteur. */
    const fixKey = linked ? pairKey(leftClip.movingSrc, rightClip.movingSrc) : '';
    const [linkFixes] = useState(() => fixesInLink());
    const [sent, setSent] = useState<{ key: string; fixes: SentFix[] } | null>(null);
    const stored = useMemo(() => readFixes(fixKey), [fixKey]);
    const mine = sent?.key === fixKey ? sent.fixes : stored;
    const applied = linkFixes.length ? linkFixes : mine;
    const pieces = useMemo(() => (found ? applyFixes(found.pieces, applied) : null), [found, applied]);
    /** Paire que le visiteur est en train de corriger. */
    const [fixingPair, setFixingPair] = useState('');
    const fixing = fixingPair === pair;
    /** Ce qui bouge pendant la correction, si un côté a bougé sans l'autre, et images affichées avant elle. */
    const [moving, setMoving] = useState<Moving>('both');
    const [changed, setChanged] = useState(false);
    const keptFix = useRef(false);
    /** Corrections d'avant chaque changement, pour « Undo ». */
    const earlier = useRef<SentFix[][]>([]);
    const beforeFix = useRef<[number, number]>([0, 0]);
    // Premier moment où les deux vidéos montrent la même chose.
    const startA = pieces ? Math.max(0, pieces[0]!.from, -pieces[0]!.offset) : 0;
    const startB = pieces ? startA + pieces[0]!.offset : 0;
    /** Image demandée par le lien (« &at= », en secondes), depuis /admin. */
    const [asked, setAsked] = useState(() => Number(new URLSearchParams(window.location.search).get('at')) || 0);
    const [openA, openB] = asked > 0 ? [asked, pieces ? placeFor(pieces, asked).time : asked] : [startA + MIDDLE_OF_FIRST_FRAME, startB + MIDDLE_OF_FIRST_FRAME];
    const [leftSrc, rightSrc] = found?.sources ?? [leftClip, rightClip].map(clip => (clip.movingSrc && still?.source) || clip.movingSrc) as [string, string];
    /** Vidéos à ouvrir, une fois leur calage connu. Nos lecteurs n'arrivent qu'ensuite ; ceux du navigateur ne servent que s'il ne sait pas sortir les images. */
    const toOpen = found || still ? `${leftClip.movingSrc && leftSrc} ${rightClip.movingSrc && rightSrc}` : '';
    const [opened, setOpened] = useState<{ key: string; films: (FrameReader | null)[] | null } | null>(null);
    const films = opened?.key === toOpen ? opened.films : null;
    const searching = (linked && !found) || (withStill && !stillFound) || (toOpen !== '' && opened?.key !== toOpen);
    const [filmA, filmB] = films ?? [];
    const startTime = (start: number) => still?.time ?? start;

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

    /** Calage trouvé et pas en cours de correction : aucun côté ne se déplace seul, il fait foi. */
    const locked = linked && pieces !== null && !fixing && (fixKey !== '' || phone || stacked);

    /** Place de la vidéo de droite d'après le calage trouvé ; null si un côté a été déplacé à la main. */
    const placeAt = useCallback((time: number) => {
        const [a, b] = [leftRef.current, rightRef.current];
        if (!pieces || !a || !b) return null;
        // Pendant une correction, le calage trouvé vaut tant qu'aucun côté n'a bougé seul, même d'une image.
        if (fixing) return changed ? null : placeFor(pieces, time);
        if (locked || (loopRequest.current && following.current)) return placeFor(pieces, time);
        if (Math.abs(placeFor(pieces, a.time()).time - b.time()) > BY_HAND) return null;
        return placeFor(pieces, time);
    }, [pieces, locked, fixing, changed]);

    const isEmpty = useCallback(() => Boolean(leftRef.current && placeAt(leftRef.current.time())?.held), [placeAt]);

    const pause = useCallback(() => {
        const [a, b] = [leftRef.current, rightRef.current];
        attempt.current++;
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
        const other = following.current && pieces ? placeFor(pieces, time).time : time + offset.current;
        a.seek(time);
        if (other > 0 && other < b.video.duration) b.seek(other);
    }, [stop, pieces]);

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
        const place = aligned && pieces ? placeFor(pieces, a.time()) : placeAt(a.time());
        following.current = place !== null;
        offset.current = place?.offset ?? b.time() - a.time();

        if (filmA && filmB) {
            const shift = offset.current;
            const otherOf = (time: number) => (following.current && pieces ? placeFor(pieces, time).time : time + shift);
            const end = following.current && pieces ? commonRange(pieces, filmA.duration, filmB.duration).to : Infinity;
            const fits = (order: number) => {
                const time = filmA.middle(order);
                const other = otherOf(time);
                return order < filmA.count && (!following.current || (time >= startA && time < end)) && other >= 0 && other < filmB.duration;
            };
            /** Où reprendre quand l'une des deux est finie. */
            const start = filmA.at(following.current ? startA + MIDDLE_OF_FIRST_FRAME : Math.max(0, -shift) + MIDDLE_OF_FIRST_FRAME);
            let known = { key: '', first: start, last: filmA.count - 1 };
            /** Première et dernière image à jouer : tout, ou le passage répété d'un côté ou de l'autre. */
            const limits = () => {
                const [left, right] = [a.region(), b.region()];
                const key = left ? `${left.from} ${left.to}` : right ? `right ${right.from} ${right.to}` : '';
                if (key === known.key) return known;
                known = { key, first: start, last: filmA.count - 1 };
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
            await a.video.play();
            paired.current = true;
            let rate = a.video.playbackRate || speed;
            let waiting = false;
            let shown = -1;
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
                if (image && drawing && order !== shown) {
                    b.present(drawing, filmB.middle(other));
                    a.present(image, filmA.middle(order));
                    shown = order;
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

            const timeA = a.video.currentTime;
            const timeB = b.video.currentTime;
            // Lecture ralentie (onglet chargé) : on peut ne voir le retour au début qu'un peu plus tard.
            const wrapped = timeB < previousB && !waiting && (timeB < JUMP || (previousB > b.video.duration - 2 && timeB < 2));
            // Les dessins ne sont pas toujours dans l'ordre : leur fin n'est pas forcément celle de l'animation.
            const restarted = wrapped && (!pieces || timeA >= pieces.at(-1)!.from);
            if (following.current && pieces) {
                // Fin d'une des vidéos, ou moment d'avant le début commun : les deux y retournent ensemble.
                const { to: end } = commonRange(pieces, a.video.duration, b.video.duration);
                if (restarted || timeA < startA - JUMP || timeA >= end) {
                    waiting = false;
                    b.video.playbackRate = a.video.playbackRate;
                    offset.current = startB - startA;
                    previousA = startA + MIDDLE_OF_FIRST_FRAME;
                    previousB = startB + MIDDLE_OF_FIRST_FRAME;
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
                b.video.playbackRate = following.current && pieces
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
    }, [speed, pause, stop, pieces, placeAt, startA, startB, filmA, filmB]);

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
        // Au bout d'une des vidéos, on s'arrête : continuer d'un seul côté casserait le calage.
        if (!a.canStep(direction)) return;
        const next = a.time() + direction * FRAME;
        // Calage trouvé : on reste sur le passage où il y a des dessins.
        if ((locked || (fixing && !changed)) && pieces) {
            const { from, to } = commonRange(pieces, a.video.duration, b.video.duration);
            if (direction > 0 ? next >= to : next < from) return;
        }
        const place = placeAt(next);
        if (place) {
            // Calage verrouillé : hors du passage commun, le dessin attend sur sa première ou dernière image.
            if (!locked && !fixing && (place.time <= 0 || place.time >= b.video.duration)) return;
            a.step(direction);
            // D'après la vraie cadence de la vidéo, qui n'est pas toujours de 24 images par seconde.
            b.seek(within(placeFor(pieces!, a.time()).time, b.video));
        } else if (b.canStep(direction)) {
            a.step(direction);
            b.step(direction);
        }
    }, [pause, placeAt, pieces, locked, fixing, changed]);

    useEffect(() => {
        if (!linked) return;
        const controller = new AbortController();
        const { signal } = controller;
        // Vidéo trop lourde ou indisponible : on lit l'original. L'adresse diffère de celle
        // du lecteur de la page, sinon le navigateur fait attendre le deuxième chargement.
        const originals: Match = { pieces: null, sources: [`${leftClip.movingSrc}?compare`, `${rightClip.movingSrc}?compare`] };
        const key = pairKey(leftClip.movingSrc, rightClip.movingSrc);
        const search = async (): Promise<Match> => {
            const stored = await storedMatch(key, [leftClip.id, rightClip.id], [leftClip.movingSrc, rightClip.movingSrc]);
            signal.throwIfAborted();
            if (stored && 'pieces' in stored.record) {
                if (stored.check) setToCheck(key);
                return { ...originals, pieces: stored.record.pieces, fps: stored.record.fps };
            }
            const result = await matchClips(leftClip.movingSrc, rightClip.movingSrc, signal, progress => {
                setBlocked(progress.blocked ? pair : '');
                showProgress(rootRef.current, progress);
            });
            if (!signal.aborted) shareMatch(key, [leftClip.id, rightClip.id], recordOf(result.pieces, result.fps));
            return result;
        };
        search()
            .catch(() => (leftClip.isVideo && rightClip.isVideo ? originals : null))
            .then(result => {
                if (signal.aborted) return;
                if (result) setMatch({ pair, ...result });
                else setUnreadable(pair);
            });
        return () => controller.abort();
    }, [linked, leftClip, rightClip, pair]);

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

    useEffect(() => {
        if (!withStill) return;
        const controller = new AbortController();
        const { signal } = controller;
        const [moving, drawing] = leftClip.movingSrc ? [leftClip, rightClip] : [rightClip, leftClip];
        const key = pairKey(moving.movingSrc, drawing.imageSrc);
        const search = async (): Promise<FoundStill> => {
            const stored = await storedMatch(key, [moving.id, drawing.id], [moving.movingSrc, drawing.imageSrc]);
            signal.throwIfAborted();
            if (stored && 'still' in stored.record) {
                if (stored.check) setToCheck(key);
                return { ...stored.record.still, source: `${moving.movingSrc}?compare` };
            }
            const result = await matchStill(moving.movingSrc, drawing.imageSrc, signal, progress => {
                setBlocked(progress.blocked ? pair : '');
                showProgress(rootRef.current, progress);
            });
            if (!signal.aborted) shareMatch(key, [moving.id, drawing.id], { still: result });
            return result;
        };
        search()
            .catch(() => null)
            .then(result => { if (!signal.aborted) setStillMatch({ pair: stillPair, result }); });
        return () => controller.abort();
    }, [withStill, leftClip, rightClip, pair, stillPair]);

    const [first, second] = withStill && !leftClip.movingSrc ? [rightClip, leftClip] : [leftClip, rightClip];
    const storeKey = pairKey(first.movingSrc, withStill ? second.imageSrc : second.movingSrc);

    // Le calage affiché vient d'une seule personne : on le refait ici pour le confirmer. Jamais pendant
    // la lecture ni un geste, qui seraient ralentis, ni sur téléphone, où ce serait télécharger pour rien.
    useEffect(() => {
        if (!toCheck || toCheck !== storeKey || searching || playing || phone) return;
        let controller: AbortController | undefined;
        let timer: ReturnType<typeof setTimeout>;
        const check = async (signal: AbortSignal) => {
            const quiet = () => undefined;
            const result = withStill ? { still: await matchStill(first.movingSrc, second.imageSrc, signal, quiet) }
                : await matchClips(first.movingSrc, second.movingSrc, signal, quiet).then(({ pieces, fps }) => recordOf(pieces, fps));
            if (signal.aborted) return;
            shareMatch(toCheck, [first.id, second.id], result);
            setToCheck('');
        };
        const later = () => {
            controller?.abort();
            clearTimeout(timer);
            timer = setTimeout(() => {
                controller = new AbortController();
                void check(controller.signal).catch(() => undefined);
            }, CHECK_AFTER_MS);
        };
        later();
        const gestures = ['pointerdown', 'keydown', 'wheel'] as const;
        for (const name of gestures) window.addEventListener(name, later, { passive: true });
        return () => {
            clearTimeout(timer);
            controller?.abort();
            for (const name of gestures) window.removeEventListener(name, later);
        };
    }, [toCheck, storeKey, searching, playing, phone, withStill, first, second]);

    const showStill = () => {
        const player = leftRef.current ?? rightRef.current;
        if (!player || !still || still.time === null) return;
        player.video.pause();
        player.seek(still.time);
    };

    /** Garde le calage que le visiteur a réglé à la main, et le rend pour l'envoyer. */
    const applyMine = async (alone: boolean): Promise<Correction | null> => {
        const [a, b] = [leftRef.current, rightRef.current];
        if (!a || !b || !fixKey) return null;
        pause();
        const [timeA, timeB] = [a.time(), b.time()];
        // Une seule image d'écart est déjà une correction : on compare les images, pas les secondes.
        const place = pieces && placeFor(pieces, timeA);
        const before = place && !place.held ? within(place.time, b.video) : null;
        if (before !== null && (filmB ? filmB.at(before) === filmB.at(timeB) : Math.abs(before - timeB) < FRAME / 2)) return null;
        // Une correction au même endroit remplace la précédente.
        const pose = alone ? await poseAt(timeA) : undefined;
        const others = mine.filter(({ time, none, pose: one }) => {
            const part = none ?? one;
            return part ? timeA < part.from || timeA >= part.to : alone || Math.abs(time - timeA) > 0.5;
        });
        // Les lecteurs restent sur les images choisies.
        setAsked(timeA);
        return keepFixes([...others, { ...fixAt(timeA, timeB), ...(pose && { pose }) }]);
    };
    /** L'image affichée, et ses voisines identiques. */
    const poseAt = async (time: number) => (filmA ? poseAround(filmA, filmA.at(time)) : { from: Math.max(0, time - FRAME / 2), to: time + FRAME / 2 });
    const fixAt = (timeA: number, timeB: number): SentFix => {
        const numberOf = (film: FrameReader | null | undefined, time: number, fps = 1 / FRAME) => (film ? film.at(time) : Math.floor(time * fps)) + 1;
        return { time: timeA, other: timeB, frame: numberOf(filmA, timeA, found?.fps?.[0]), drawing: numberOf(filmB, timeB, found?.fps?.[1]) };
    };
    const keepFixes = (wanted: SentFix[]): Correction => {
        earlier.current.push(mine);
        const fixes = wanted.slice(-MAX_FIXES);
        saveFixes(fixKey, fixes);
        setSent({ key: fixKey, fixes });
        return { fixes, result: recordOf(applyFixes(found?.pieces ?? null, fixes), found?.fps) };
    };
    const undoMine = (): Correction | null => {
        const fixes = earlier.current.pop() ?? NO_FIXES;
        const [a, b] = [leftRef.current, rightRef.current];
        pause();
        saveFixes(fixKey, fixes);
        setSent({ key: fixKey, fixes });
        const result = applyFixes(found?.pieces ?? null, fixes);
        if (a && b && result) {
            const time = a.time();
            setAsked(time);
            a.seek(time);
            b.seek(within(placeFor(result, time).time, b.video));
        }
        return fixes.length ? { fixes, result: recordOf(result, found?.fps) } : null;
    };
    /** Le plan affiché à gauche n'existe pas dans les dessins : il ne sera plus comparé. */
    const applyNone = async (whole: boolean): Promise<Correction | null> => {
        const [a, b] = [leftRef.current, rightRef.current];
        if (!a || !b || !fixKey || !pieces) return null;
        const [timeA, timeB] = [a.time(), b.time()];
        const around = pieces.findLast(piece => piece.from <= timeA) ?? pieces[0]!;
        // Sans accès aux images, le passage trouvé par la recherche tient lieu de plan.
        const none = whole ? (filmA && await shotAround(filmA, filmA.at(timeA))) || { from: around.from, to: Math.min(around.to, a.video.duration) } : await poseAt(timeA);
        const fixes = [...mine.filter(({ time }) => time < none.from || time >= none.to), { ...fixAt(timeA, timeB), none }];
        const rest = applyFixes(found?.pieces ?? null, fixes);
        if (!rest?.length) {
            a.seek(timeA);
            return null;
        }
        // On reste dessus : l'image grisée montre que ce plan n'est plus comparé.
        setAsked(timeA);
        a.seek(timeA);
        b.seek(within(placeFor(rest, timeA).time, b.video));
        return keepFixes(fixes);
    };
    const removeMine = () => {
        pause();
        saveFixes(fixKey, []);
        setSent({ key: fixKey, fixes: NO_FIXES });
        setAsked(0);
        // Les images reviennent tout de suite au calage trouvé tout seul.
        const base = found?.pieces;
        if (!base) return;
        const time = Math.max(0, base[0]!.from, -base[0]!.offset) + MIDDLE_OF_FIRST_FRAME;
        leftRef.current?.seek(time);
        rightRef.current?.seek(placeFor(base, time).time);
    };
    const onFixing = (state: 'start' | 'kept' | 'back' | 'done' | 'cancelled') => {
        pause();
        const [a, b] = [leftRef.current, rightRef.current];
        if (state === 'start') {
            setStacked(false);
            earlier.current = [];
        }
        // Abandonnée, la correction laisse les deux images à leur place d'avant.
        if (state === 'cancelled' && a && b) {
            a.seek(beforeFix.current[0]);
            b.seek(beforeFix.current[1]);
        }
        if (state === 'done' || (state === 'cancelled' && !keptFix.current)) setFixingPair('');
        else setFixingPair(pair);
        keptFix.current = state === 'kept' || (keptFix.current && (state === 'cancelled' || state === 'back'));
        setMoving('both');
        setChanged(false);
        if (a && b && state !== 'cancelled') beforeFix.current = [a.time(), b.time()];
    };
    /** Un côté déplacé sans l'autre, ou les deux ensemble. */
    const onFixMove = (choice: Moving) => {
        setMoving(choice);
        if (choice === 'both') return;
        pause();
        if (changed) return;
        const [a, b] = [leftRef.current, rightRef.current];
        // Avant que l'image ne bouge : « Cancel » y revient.
        if (a && b) beforeFix.current = [a.time(), b.time()];
        setChanged(true);
    };
    const question = withStill ? 'Is this the right frame?' : 'Do both sides line up?';
    /** Arrête la lecture et donne l'image affichée, à signaler. */
    const wrongFrame = () => {
        const [a, b] = [leftRef.current, rightRef.current];
        if (!a || !b) return null;
        pause();
        const { time, frame, drawing } = fixAt(a.time(), b.time());
        return { time, frame, drawing };
    };
    const shown = withStill ? still?.time != null : SELF_FIX ? linked && Boolean(found) : pieces !== null;
    const opinion = storeKey && !searching && shown && (!SELF_FIX ? (
        <MatchQuestion key={storeKey} pair={storeKey} clips={[first.id, second.id]} question={question} wrongFrame={linked ? wrongFrame : undefined} />
    ) : (
        <MatchOpinion
            key={storeKey}
            pair={storeKey}
            clips={[first.id, second.id]}
            question={question}
            manual={!withStill && found?.pieces === null}
            sides={{ left: leftRef, right: rightRef }}
            moving={moving}
            onMove={onFixMove}
            bothBar={<SharedTimeline left={leftRef} right={rightRef} onScrub={pause} pieces={pieces} placeAt={placeAt} />}
            onStepBoth={step}
            changed={changed}
            frame={() => fixAt(leftRef.current?.time() ?? 0, 0).frame}
            onFixing={onFixing}
            applyNone={applyNone}
            undoMine={undoMine}
            playing={playing}
            onPlay={() => void (playing ? pause() : play())}
            applyMine={linked && fixKey ? applyMine : undefined}
        />
    ));

    const restart = () => {
        const [a, b] = [leftRef.current, rightRef.current];
        if (!a || !b) return;
        pause();
        // Un côté a pu être lancé seul : sans l'arrêter, il repartirait aussitôt de travers.
        a.video.pause();
        b.video.pause();
        const [timeA, timeB] = [a.time(), b.time()];
        // Calage trouvé : on revient toujours au premier plan commun, même si un côté a été déplacé.
        if (pieces) {
            a.seek(startA + MIDDLE_OF_FIRST_FRAME);
            b.seek(startB + MIDDLE_OF_FIRST_FRAME);
            return;
        }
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

    // Au clavier, les flèches et la barre d'espace pilotent les deux côtés.
    useEffect(() => {
        if (!linked || fixing) return;
        const onKey = (event: KeyboardEvent) => {
            if (event.ctrlKey || event.metaKey || event.altKey) return;
            const forward = event.key === 'ArrowRight' || event.key === '.';
            const backward = event.key === 'ArrowLeft' || event.key === ',';
            const space = event.key === ' ' && !(event.target as HTMLElement).closest('button, a');
            // La fenêtre de la vidéo à partager garde le clavier pour elle.
            if ((event.target as HTMLElement).closest('dialog[aria-label="Comparison video"]')) return;
            if (!forward && !backward && !space) return;
            event.preventDefault();
            event.stopImmediatePropagation();
            if (!space) step(forward ? 1 : -1, event.repeat);
            else if (!event.repeat) void (loopRequest.current ? pause() : play());
        };
        window.addEventListener('keydown', onKey, { capture: true });
        return () => window.removeEventListener('keydown', onKey, { capture: true });
    }, [linked, fixing, step, play, pause]);

    const choose = (select: (version: ClipVersion) => void) => (version: ClipVersion) => {
        pause();
        setAsked(0);
        select(version);
    };

    // Une fois calées, les barres du bas pilotent les deux vidéos. Sans calage sûr, chacune garde
    // ses commandes. Pendant une correction, on bouge les deux ensemble ou un seul (voir fix-sync.tsx).
    const bare = linked && (stacked || fixing || (searching ? phone : locked));
    // Une image fixe passe au-dessus : les commandes de la vidéo, dessous, restent entières.
    const leftOnTop = !isPlayable(leftClip) && isPlayable(rightClip);
    // Avec un calage trouvé, ou quand un côté n'a plus ses commandes, lecture et pause valent pour
    // les deux. Sans calage sûr, chacun reste seul, pour les caler à la main.
    const together: Together | undefined = linked && !searching && (bare || pieces !== null)
        ? { playing, speed, play: aligned => void play(aligned), pause, setSpeed: changeSpeed }
        : undefined;
    const views = [
        { label: 'Side by side', icon: Columns2, value: false },
        { label: 'One screen', icon: Layers2, value: true },
    ];

    return (
        <div ref={rootRef} className="flex-1 flex flex-col">
            <div className={`self-center flex flex-wrap items-center justify-center gap-x-5 gap-y-3 mb-6 ${fixing ? 'hidden' : ''}`}>
            <div role="group" aria-label="View" className="flex p-1 rounded-full bg-surface-muted border border-border">
                {views.map(({ label, icon: Icon, value }) => (
                    <button key={label} type="button" aria-pressed={stacked === value} onClick={() => { moveCut(stageRef.current, 50); setStacked(value); }} className={`flex items-center gap-2 px-4 py-2 rounded-full text-sm font-semibold touch-manipulation transition-colors duration-200 ${stacked === value ? 'bg-white/15 text-foreground' : 'text-muted-foreground hover:text-foreground'}`}>
                        <Icon size={16} aria-hidden="true" />
                        {label}
                    </button>
                ))}
            </div>
            {pieces && hasExtra(pieces) && (
                <label className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground cursor-pointer touch-manipulation">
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
            <div ref={stageRef} className={stacked ? `grid grid-cols-1 w-full max-w-[min(100%,124vh)] mx-auto mt-auto ${searching ? 'mb-auto' : ''}` : `grid grid-cols-1 lg:grid-cols-2 ${bare ? 'gap-3' : 'gap-6'} ${fixing ? 'w-full mx-auto max-w-[max(15rem,calc((100dvh-30rem)*8/9))] lg:max-w-[max(32rem,calc((100dvh-20.5rem)*32/9))]' : ''} my-auto`}>
                <Side title={left.title} versions={left.versions} selected={leftClip} playable={isPlayable(leftClip)} onSelect={choose(setLeftClip)} playerRef={leftRef} searching={searching} src={leftSrc} film={filmA ?? undefined} fps={filmA?.fps ?? found?.fps?.[0]} startTime={startTime(openA)} fit={fit} stacked={stacked} bare={bare} together={together} onPick={fixing ? () => setMoving('left') : undefined} highlighted={fixing && moving === 'left'} bar={fixing && <SideBar name="Animation" player={leftRef} onMove={() => onFixMove('left')} />} onMove={cancelStart} clip={stacked && leftOnTop ? LEFT_OF_CUT : undefined} />
                <Side title={right.title} versions={right.versions} selected={rightClip} playable={isPlayable(rightClip)} onSelect={choose(setRightClip)} playerRef={rightRef} searching={searching} src={rightSrc} film={filmB ?? undefined} fps={filmB?.fps ?? found?.fps?.[1]} startTime={startTime(openB)} fit={fit} stacked={stacked} bare={bare} together={together} onPick={fixing ? () => setMoving('right') : undefined} onMove={cancelStart} clip={stacked && !leftOnTop ? RIGHT_OF_CUT : undefined} highlighted={fixing && moving === 'right'} bar={fixing && <SideBar name="Drawings" player={rightRef} onMove={() => onFixMove('right')} />} isEmpty={isEmpty} note={(!fixing || !changed) && pieces && (pieces.length > 1 || mine.some(fix => fix.none)) && <NoMatchNote left={leftRef} placeAt={placeAt} silent={stacked} gray={gray} />} />
                {stacked && !searching && (
                    <div className="relative z-[2] self-start [grid-area:1/1] aspect-video">
                        <Reveal box={stageRef} input={cutRef} left={left.title} right={right.title} />
                    </div>
                )}
            </div>
            {/* Sur téléphone, les versions passent sous les deux vidéos : elles restent collées. */}
            {bare && !stacked && !fixing && (left.versions.length > 1 || right.versions.length > 1) && (
                <div className="lg:hidden mt-6 space-y-4">
                    {[{ side: left, clip: leftClip, select: setLeftClip }, { side: right, clip: rightClip, select: setRightClip }].map(({ side, clip, select }) => side.versions.length > 1 && (
                        <div key={side.title}>
                            <h3 className="text-sm font-bold text-foreground">Other versions: <span className="font-normal text-muted-foreground">{side.title}</span></h3>
                            <VersionList versions={side.versions} selected={clip} onSelect={choose(select)} />
                        </div>
                    ))}
                </div>
            )}
            {stacked && !searching && (
                <div className="w-full max-w-[min(100%,124vh)] mx-auto mt-3 mb-auto flex items-center gap-4">
                    <div className="flex-1 min-w-0">{linked && <SharedTimeline left={leftRef} right={rightRef} onScrub={pause} pieces={pieces} placeAt={placeAt} />}</div>
                    <button type="button" onClick={swap} title="Switch between both versions (x)" className="btn-smooth shrink-0 flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold bg-foreground text-background hover:bg-white">
                        <ArrowLeftRight size={16} aria-hidden="true" />
                        Switch
                    </button>
                </div>
            )}

            {!linked && (!withStill || stillFound) && (
                <div className="sticky bottom-0 z-10 mt-6 flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
                    <p role="status" className="px-3 py-1 rounded-full bg-black/70 text-sm text-center text-muted-foreground">
                        {still?.time != null ? (still.sure ? 'This is the matching frame.' : 'This is the closest frame we found. If it isn\'t the right one, move the video by hand.')
                            : leftClip.movingSrc && rightClip.movingSrc ? 'Your browser can\'t line up this GIF with the video.'
                                : withStill ? 'We couldn\'t find this drawing in the video.' : 'Both are still images, so there is nothing to play.'}
                    </p>
                    {still?.time != null && (
                        <button type="button" onClick={showStill} className="btn-smooth inline-flex items-center gap-2 h-10 px-4 rounded-full border border-white/15 bg-surface-muted text-sm font-semibold text-foreground hover:border-white/35 touch-manipulation">
                            <RotateCcw size={16} aria-hidden="true" />
                            Back to this frame
                        </button>
                    )}
                    {opinion}
                </div>
            )}

            {(linked || searching) && (
                <div className={`${fixing ? 'mt-3' : 'sticky bottom-0 z-10 mt-6'} flex flex-col items-center gap-2`}>
                    <p role="status" className={found && pieces === null ? 'px-3 py-1 rounded-full bg-black/70 text-sm text-center text-muted-foreground' : 'sr-only'}>
                        {found && (pieces === null ? 'No sure match. Line up both sides by hand.' : 'Matching frames found.')}
                    </p>
                    {searching && blocked === pair ? (
                        <div className="w-full max-w-md px-5 py-4 rounded-2xl bg-surface-muted border border-white/15 shadow-[0_8px_30px_rgba(0,0,0,0.6)] text-center">
                            <button type="button" onClick={() => { unlockVideos(); setBlocked(''); }} className="btn-smooth inline-flex items-center gap-2 px-6 py-3 rounded-full bg-foreground text-background text-sm font-semibold hover:bg-white touch-manipulation">
                                <Play size={16} className="fill-current" aria-hidden="true" />
                                Start comparing
                            </button>
                            <p className="mt-2 text-xs text-muted-foreground">Your phone paused the videos, often because of Low Power Mode.</p>
                        </div>
                    ) : null}
                    {bare && !stacked && !searching && !fixing && (
                        <div className="w-full max-w-md px-5 py-1 rounded-full bg-surface-muted border border-white/15">
                            <SharedTimeline left={leftRef} right={rightRef} onScrub={pause} pieces={pieces} placeAt={placeAt} />
                        </div>
                    )}
                    {searching ? <div className={blocked === pair ? 'hidden' : 'contents'}><MatchProgressBar key={`${pair} ${stillPair}`} /></div> : !fixing && <div role="group" aria-label="Both videos" className="flex items-center gap-1 p-1.5 rounded-full bg-surface-muted border border-white/15 shadow-[0_8px_30px_rgba(0,0,0,0.6)]">
                        <span className="hidden sm:block pl-3 pr-1 text-sm font-semibold text-foreground">Both</span>
                        <HoldButton className={iconButton} onStep={repeated => step(-1, repeated)} aria-label="Previous frame on both" title="Previous frame on both (←)">
                            <ChevronLeft size={22} aria-hidden="true" />
                        </HoldButton>
                        <button
                            type="button"
                            onClick={() => void (playing ? pause() : play())}
                            aria-label={playing ? 'Pause both' : 'Play both'}
                            title="Play or pause both (space)"
                            className="btn-smooth w-10 h-10 shrink-0 flex items-center justify-center rounded-full bg-foreground text-background touch-manipulation"
                        >
                            {playing ? <Pause size={18} className="fill-current" aria-hidden="true" /> : <Play size={18} className="fill-current" aria-hidden="true" />}
                        </button>
                        <HoldButton className={iconButton} onStep={repeated => step(1, repeated)} aria-label="Next frame on both" title="Next frame on both (→)">
                            <ChevronRight size={22} aria-hidden="true" />
                        </HoldButton>
                        <SpeedPicker speed={speed} onChange={changeSpeed} className="mx-1" />
                        <button type="button" onClick={restart} className={iconButton} aria-label="Back to the start" title="Back to the start, with both sides lined up">
                            <RotateCcw size={18} aria-hidden="true" />
                        </button>
                    </div>}
                    {opinion}
                    {!searching && !fixing && !linkFixes.length && mine.length > 0 && (
                        <button type="button" onClick={removeMine} className="px-3 py-1 rounded-full bg-black/70 text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground touch-manipulation">
                            Remove my fix
                        </button>
                    )}
                </div>
            )}
        </div>
    );
}
