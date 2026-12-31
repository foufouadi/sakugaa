/**
 * Trouve l'écart de temps entre une animation et ses dessins. On compare les contours
 * des images, car ni les couleurs ni les ombres ne se ressemblent, puis on cherche le
 * décalage pour lequel toute la suite d'images correspond. On cale plan par plan quand
 * c'est assez sûr, sinon avec un seul décalage. Tout se passe dans le navigateur.
 */
import { decodeFrames } from '@/lib/decode-frames';
import { piecesOf } from '@/lib/drawings';
import { alignShots, type Shot, type Table } from '@/lib/align-shots';
import type { Source } from '@/lib/frame-reader';
import { fitRect, frameImage, H, likelyFramings, ratioOf, stretch, W, type Framing, type Gray } from '@/lib/framing';
import { gifToVideo } from '@/lib/gif-video';
import { receive } from '@/lib/incoming';
import { describe, MIN_OVERLAP, similarity } from '@/lib/edges';
import { createPool } from '@/lib/edges-pool';
import { exactEdges, type Alike, type Frames, type Passage } from '@/lib/exact-edges';
import { FRAME } from '@/lib/frame-rate';
import { exactPoses, type Film } from '@/lib/exact-poses';
import { filmCuts } from '@/lib/film-cuts';
import { joinPieces, type Piece } from '@/lib/pieces';
import type { Rates } from '@/lib/match-record';
import { followFound } from '@/lib/same-edit';
import { createShrinker, shrinkFrame, type ShrinkJob } from '@/lib/shrink';
import { straighten } from '@/lib/straighten';

/** Une image sur deux suffit pour la recherche ; le réglage final se fait à l'image près. */
const STEP = 2 * FRAME;
const MAX_SAMPLES = 1800;
export const MAX_BYTES = 120_000_000;
const SEEK_TIMEOUT_MS = 4000;

/** Plus serré, un seul décalage pour toute la vidéo n'est plus assez sûr. */
const MIN_SINGLE_ZOOM = 0.7;
type Pool = ReturnType<typeof createPool>;
/** Image à montrer pendant la recherche. */
type Picture = HTMLVideoElement | VideoFrame | HTMLImageElement;

export interface MatchProgress {
    percent: number;
    /** Octets reçus et à recevoir ; size vaut 0 tant que les deux tailles ne sont pas connues. */
    received: number;
    size: number;
    /** Images lues et à lire, des deux côtés. */
    read: number;
    total: number;
    /** Vidéo qui vient d'avancer : 0 à gauche, 1 à droite. */
    side: 0 | 1;
    picture?: Picture;
    /** Une seule vidéo, comparée à un dessin fixe. */
    single?: boolean;
    /** L'iPhone (mode économie d'énergie) attend un toucher pour lire les vidéos. */
    blocked?: boolean;
}

/** Part de chaque étape dans la barre de progression. */
const LOADING = 60;
const READING = 20;
const COMPARING = 10;
const ALIGNING = 10;

interface SideProgress { loaded: number; received: number; size: number; read: number; total: number; blocked?: boolean }
type Report = (change: Partial<SideProgress>, picture?: Picture) => void;

interface Samples {
    /** Adresse de la vidéo téléchargée. */
    url: string;
    blob: Blob;
    images: Gray[];
    /** Images intermédiaires (« between[i] » suit « images[i] »), quand la vidéo a été décodée d'une traite. */
    between?: Gray[];
    /** Toutes ses images, plus fines et à sa vraie cadence : pour trouver le dessin exact. */
    film?: Film;
    /** Lecteur de secours, quand elle ne peut pas l'être. */
    video?: HTMLVideoElement;
}

/** Derniers clips lus : changer de version d'un seul côté ne relit pas l'autre. */
const recent = new Map<string, Samples>();
const MAX_RECENT = 3;

function forget(src: string, { video, url }: Samples) {
    recent.delete(src);
    if (video) close(video);
    URL.revokeObjectURL(url);
}
/** À la fermeture de la comparaison : ces vidéos et leurs images prennent des dizaines de Mo. */
export function forgetVideos() {
    for (const [src, samples] of recent) forget(src, samples);
}

/** Clip déjà lu, d'après l'adresse donnée au lecteur. */
const readAt = (url: string) => [...recent.values()].find(known => known.url === url);

/** Contenu d'une vidéo déjà téléchargée ; null sinon. */
export async function downloaded(url: string): Promise<Uint8Array<ArrayBuffer> | null> {
    const samples = readAt(url);
    return samples ? new Uint8Array(await samples.blob.arrayBuffer()) : null;
}

/** Lancements refusés, à refaire au prochain toucher de l'utilisateur. */
const waiting = new Set<() => void>();

/** À appeler directement dans un clic : l'iPhone n'accepte le lancement que pendant le toucher. */
export function unlockVideos() {
    const runs = [...waiting];
    waiting.clear();
    for (const run of runs) run();
}

/** Lance la vidéo une fois ; si l'appareil refuse, attend un toucher. */
async function start(video: HTMLVideoElement, signal: AbortSignal, onBlocked: () => void): Promise<void> {
    const refused = await Promise.race([
        video.play().then(() => false, (error: unknown) => error instanceof DOMException && error.name === 'NotAllowedError'),
        new Promise<false>(resolve => setTimeout(() => resolve(false), 1000)),
    ]);
    if (!refused) return;
    onBlocked();
    await new Promise<void>((resolve, reject) => {
        const run = () => { signal.removeEventListener('abort', abort); void video.play().catch(() => undefined).finally(resolve); };
        const abort = () => { waiting.delete(run); reject(new Error('Annulé')); };
        waiting.add(run);
        signal.addEventListener('abort', abort, { once: true });
    });
}

const PAUSE_EVERY_MS = 12;
let lastPause = 0;
/** Laisse la page respirer pendant les calculs, mais seulement quand il le faut. */
async function breathe() {
    if (performance.now() - lastPause < PAUSE_EVERY_MS) return;
    await new Promise(resolve => setTimeout(resolve));
    lastPause = performance.now();
}

function once(video: HTMLVideoElement, event: 'loadedmetadata' | 'seeked', signal: AbortSignal): Promise<void> {
    return new Promise((resolve, reject) => {
        const finish = (error?: Error) => {
            clearTimeout(timer);
            video.removeEventListener(event, done);
            video.removeEventListener('error', failed);
            signal.removeEventListener('abort', failed);
            if (error) reject(error); else resolve();
        };
        const done = () => finish();
        const failed = () => finish(new Error('Vidéo illisible'));
        const timer = setTimeout(failed, SEEK_TIMEOUT_MS);
        video.addEventListener(event, done);
        video.addEventListener('error', failed);
        signal.addEventListener('abort', failed);
    });
}

async function openVideo(url: string, signal: AbortSignal, report: Report): Promise<HTMLVideoElement> {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    const loaded = once(video, 'loadedmetadata', signal);
    video.src = url;
    video.load();
    await loaded.catch(error => { close(video); throw error; });
    // Safari sur iPhone ne prépare les images qu'après un premier lancement.
    await start(video, signal, () => report({ blocked: true })).catch(error => { close(video); throw error; });
    video.pause();
    report({ blocked: false });
    return video;
}

function close(video: HTMLVideoElement) {
    video.removeAttribute('src');
    video.load();
}

function createReader(video: HTMLVideoElement, signal: AbortSignal) {
    const shrink = createShrinker(video.videoWidth, video.videoHeight);
    return async (time: number): Promise<Gray> => {
        signal.throwIfAborted();
        const seeked = once(video, 'seeked', signal);
        video.currentTime = time;
        await seeked;
        return shrink(video);
    };
}

const countOf = (duration: number) => Math.min(MAX_SAMPLES, Math.ceil((duration - FRAME / 2) / STEP));
/** Images gardées à la vraie cadence : deux minutes à 60 images par seconde. */
const MAX_FILM = 7200;
/** L'écran suit une image sur ce nombre : les montrer toutes ralentirait la lecture. */
const SHOWN_EVERY = 6;

/** Une image sur ce nombre est aussi réduite dans la page. */
const CHECKED_EVERY = 64;
/** Écart moyen permis entre les deux, sur 255. */
const TOLERANCE = 4;
function isSame({ data: x }: Gray, { data: y }: Gray): boolean {
    let gap = 0;
    for (let i = 0; i < x.length; i++) gap += Math.abs(x[i]! - y[i]!);
    return gap <= TOLERANCE * x.length;
}

/** Toutes les images d'un coup ; null si le navigateur ne sait pas décoder cette vidéo. */
async function decodeSamples(run: Pool['run'], source: Source, signal: AbortSignal, report: Report): Promise<Pick<Samples, 'images' | 'between' | 'film'> | null> {
    let format: { width: number; height: number } | undefined;
    let asked = 0;
    /** À chaque essai les siennes : une image en retard d'un essai raté n'y entre pas. */
    let film: Film = { images: [], starts: [] };
    let all: Gray[] = [];
    /** Les images se réduisent à côté de la page, sauf si ce navigateur ne les y rend pas pareil : toute la recherche en serait faussée. */
    let aside = true;
    const decode = () => decodeFrames(source, (duration, starts) => {
        film = { images: [], starts: [...starts, Math.max(duration, starts.at(-1)! + FRAME / 2)] };
        all = [];
        const total = countOf(duration);
        report({ total });
        asked = total * 2;
        return Array.from({ length: asked }, (_, i) => FRAME / 2 + i * FRAME);
    }, signal, async (frame, indexes, order) => {
        const [{ images }, samples] = [film, all];
        try {
            const last = indexes.at(-1);
            if (last !== undefined && (order % SHOWN_EVERY === 0 || last === asked - 1)) report({ read: (last + 1) >> 1 }, frame);
            format ??= { width: frame.displayWidth, height: frame.displayHeight };
            const job: ShrinkJob = { kind: 'shrink', frame, ...format };
            const own = !aside || order % CHECKED_EVERY === 0 ? shrinkFrame({ ...job, frame: frame.clone() }) : null;
            const { fine, small } = aside || !own ? await run(job) : own;
            if (own && !isSame(own.fine, fine)) {
                aside = false;
                throw new Error('Image différente à côté de la page');
            }
            if (order < MAX_FILM) images[order] = fine;
            for (const index of indexes) samples[index] = small;
        } finally {
            frame.close();
        }
    });
    const complete = await decode() || (!aside && await decode());
    film.starts.length = Math.min(film.starts.length, film.images.length + 1);
    return complete ? { film, images: all.filter((_, i) => i % 2 === 0), between: all.filter((_, i) => i % 2 === 1) } : null;
}

/** Toutes les images d'une vidéo déjà ouverte ; null si ce navigateur ne sait pas les sortir. « onRead » : part déjà lue. */
export async function readFilm(run: Pool['run'], src: string, source: Source, signal: AbortSignal, onRead: (share: number) => void): Promise<Film | null> {
    const known = readAt(src)?.film;
    if (known) return known;
    const side = { read: 0, total: 0 };
    const samples = await decodeSamples(run, source, signal, change => {
        Object.assign(side, change);
        onRead(side.total ? side.read / side.total : 0);
    });
    return samples?.film ?? null;
}

async function readSamples(run: Pool['run'], src: string, signal: AbortSignal, report: Report): Promise<Samples> {
    const known = recent.get(src);
    if (known) {
        // Remis en dernier : une vidéo affichée ne doit pas être effacée.
        recent.delete(src);
        recent.set(src, known);
        report({ loaded: 1, read: known.images.length, total: known.images.length });
        return known;
    }
    const incoming = await receive(src, MAX_BYTES, signal, (received, size) => report({ loaded: received / size, received, size }));
    let source: Source = incoming;
    if (src.endsWith('.gif')) {
        await incoming.complete;
        const file = await gifToVideo(incoming.file, signal);
        source = { file, ready: async () => undefined, index: async () => undefined };
    }
    const decoded = await decodeSamples(run, source, signal, report);
    await incoming.complete;
    const blob = new Blob([source.file], { type: 'video/mp4' });
    const url = URL.createObjectURL(blob);
    let video: HTMLVideoElement | undefined;
    try {
        let samples: Samples;
        if (decoded) {
            samples = { url, blob, ...decoded };
        } else {
            video = await openVideo(url, signal, report);
            const read = createReader(video, signal);
            const images: Gray[] = [];
            const total = countOf(video.duration);
            report({ loaded: 1, total, read: 0 });
            while (images.length < total) {
                images.push(await read(FRAME / 2 + images.length * STEP));
                report({ read: images.length }, video);
            }
            samples = { url, blob, images, video };
        }
        recent.set(src, samples);
        for (const [key, old] of recent) {
            if (recent.size <= MAX_RECENT) break;
            forget(key, old);
        }
        return samples;
    } catch (error) {
        if (video) close(video);
        URL.revokeObjectURL(url);
        throw error;
    }
}

interface Match {
    /** Calage, passage par passage ; null s'il n'est pas sûr. */
    pieces: Piece[] | null;
    /** Images par seconde des deux vidéos, si on les a toutes lues. */
    fps?: Rates | undefined;
    /** Les deux vidéos déjà téléchargées, à lire directement. */
    sources: [string, string];
}

export async function matchClips(srcA: string, srcB: string, signal: AbortSignal, onProgress: (progress: MatchProgress) => void): Promise<Match> {
    const pool = createPool(signal);
    try {
        const { a, b } = await readBoth(pool.run, srcA, srcB, signal, onProgress);
        const pieces = await findPieces(pool.run, a, b, signal, onProgress).catch(() => null);
        return { pieces, sources: [a.url, b.url], ...(a.film && b.film && { fps: [fpsOf(a.film), fpsOf(b.film)] }) };
    } finally {
        pool.close();
    }
}

/** Cadence la plus courante : une image tenue plus longtemps ne doit pas la fausser. */
function fpsOf({ starts }: Film): number {
    const gaps = starts.slice(1).map((start, index) => start - starts[index]!).sort((x, y) => x - y);
    return 1 / (gaps[gaps.length >> 1] || FRAME);
}

interface FoundStill {
    /** Milieu de l'image la plus ressemblante, en secondes ; null si aucune ne convient. */
    time: number | null;
    /** Assez ressemblante pour l'affirmer. */
    sure: boolean;
    /** Partie du dessin visible à l'écran ; null quand elle n'est pas assez claire. */
    framing: Framing | null;
    /** Format de la vidéo et du dessin : largeur sur hauteur. */
    ratio: number;
    sheet: number;
    /** La vidéo déjà téléchargée. */
    source: string;
}

/** Mesurés sur 33 dessins : au-dessus du premier, presque toujours la bonne image ; au-dessous du second, rarement. */
const SURE_STILL = 0.33;
const LIKELY_STILL = 0.25;

async function openImage(src: string): Promise<HTMLImageElement> {
    const image = new Image();
    image.src = src;
    await image.decode();
    return image;
}

/** Cherche l'image de la vidéo qui va avec un dessin fixe. */
export async function matchStill(src: string, stillSrc: string, signal: AbortSignal, onProgress: (progress: MatchProgress) => void): Promise<FoundStill> {
    const side: SideProgress = { ...NOT_STARTED };
    const pool = createPool(signal);
    try {
        const [samples, image] = await Promise.all([
            readSamples(pool.run, src, signal, (change, picture) => {
                Object.assign(side, change);
                onProgress({
                    percent: Math.min(1, side.loaded) * LOADING + (side.total ? side.read / side.total : 0) * READING,
                    received: side.received, size: side.size, read: side.read, total: side.total,
                    side: 0, single: true, ...(picture && { picture }), blocked: Boolean(side.blocked),
                });
            }),
            openImage(stillSrc),
        ]);
        const images = allFrames(samples);
        const ratio = ratioOf(images[0]!);
        const still = createShrinker(image.naturalWidth, image.naturalHeight)(image);
        const { located } = await pool.run({ images, framing: { kind: 'whole', zoom: 1, dx: 0, dy: 0 }, ratio, still });
        const likely = located && located.gain >= LIKELY_STILL;
        return {
            time: located ? FRAME / 2 + located.index * (samples.between ? FRAME : STEP) : null,
            sure: Boolean(located && located.gain >= SURE_STILL),
            framing: likely ? located.framing : null,
            ratio, sheet: image.naturalWidth / image.naturalHeight, source: samples.url,
        };
    } finally {
        pool.close();
    }
}

const NOT_STARTED: SideProgress = { loaded: 0, received: 0, size: 0, read: 0, total: 0, blocked: false };

async function readBoth(run: Pool['run'], srcA: string, srcB: string, signal: AbortSignal, onProgress: (progress: MatchProgress) => void) {
    const sides: [SideProgress, SideProgress] = [{ ...NOT_STARTED }, { ...NOT_STARTED }];
    const reportFor = (side: 0 | 1): Report => (change, picture) => {
        Object.assign(sides[side], change);
        const [left, right] = sides;
        // Le total n'est connu qu'une fois les deux vidéos ouvertes.
        const total = left.total && right.total ? left.total + right.total : 0;
        const read = left.read + right.read;
        const reading = sides.reduce((sum, item) => sum + (item.total ? item.read / item.total : 0), 0) / 2;
        const received = left.received + right.received;
        const size = left.size && right.size ? left.size + right.size : 0;
        // Une petite vidéo déjà arrivée ne compte pas autant qu'une grosse en route.
        const loaded = left.loaded + right.loaded === 2 ? 1 : size ? received / size : Math.min(left.loaded, right.loaded);
        onProgress({
            percent: Math.min(1, loaded) * LOADING + reading * READING,
            received, size,
            read, total, side, ...(picture && { picture }), blocked: Boolean(left.blocked || right.blocked),
        });
    };
    const [a, b] = await Promise.all([readSamples(run, srcA, signal, reportFor(0)), readSamples(run, srcB, signal, reportFor(1))]);
    return { a, b };
}

async function findPieces(run: Pool['run'], a: Samples, b: Samples, signal: AbortSignal, onProgress: (progress: MatchProgress) => void): Promise<Piece[] | null> {
    if (Math.min(a.images.length, b.images.length) < MIN_OVERLAP) return null;

    const ratio = ratioOf(a.images[0]!);
    const { features: featuresA } = await run({ images: a.images, framing: { kind: 'whole', zoom: 1, dx: 0, dy: 0 }, ratio });
    const total = a.images.length + b.images.length;
    const advance = (percent: number) => onProgress({ percent, received: 0, size: 0, read: total, total, side: 0 });
    const framings = likelyFramings(ratioOf(b.images[0]!), ratio);
    const tables: Table[] = [];
    let plain: Float32Array[] = [];
    /** Décalage unique, s'il y en a un qui convient à toute la vidéo. */
    let single: Shot | null = null;
    let compared = 0;
    const answers = await Promise.all(framings.map(async framing => {
        const answer = await run({ images: b.images, framing, ratio, against: featuresA });
        advance(LOADING + READING + (++compared / framings.length) * COMPARING);
        return answer;
    }));
    for (const [index, framing] of framings.entries()) {
        const { features: featuresB, found } = answers[index]!;
        const { shift, sure, table } = found!;
        if (index === 0) plain = featuresB;
        tables.push(table);
        if (!sure || framing.zoom < MIN_SINGLE_ZOOM) continue;
        const first = Math.max(0, -shift);
        const last = Math.min(featuresA.length, featuresB.length - shift) - 1;
        single = { first, last, shift, zoom: index };
        break;
    }

    /** Calage à l'image près à partir de ces passages ; vide si rien ne va, ou sans toutes les images. */
    const exactPieces = async (passages: Passage[]): Promise<Piece[]> => {
        if (!a.film || !b.film) return [];
        const exact = await exactPoses(passages, a.film, b.film, framings, ratio, { describe: run, score: run });
        const drawings = straighten(a.film, b.film, exact);
        if (drawings.every(drawing => drawing < 0)) return [];
        const films = { a: a.film, b: b.film, ...await filmCuts(a.film, b.film, ratio, { describe: run, score: run }) };
        return piecesOf(followFound(films, drawings), a.film.starts, b.film.starts);
    };

    // Plan par plan : les dessins n'ont pas toujours tous les plans, ni le même rythme.
    const pauseFrom = (start: number) => async (done: number) => {
        advance(LOADING + READING + COMPARING + (start + done / 2) * ALIGNING);
        await breathe();
        signal.throwIfAborted();
    };
    // Avec toutes les images, les bords se règlent à la fin, à l'image près.
    const snap = !a.between || !b.between;
    let finest = tables[0]!;
    let shots = await alignShots(featuresA, plain, tables, pauseFrom(0), snap);
    if (shots.length) {
        const exact = await findFraming(run, featuresA, b, shots, framings, ratio);
        if (exact) {
            const { features: featuresB, found } = await run({ images: b.images, framing: exact, ratio, against: featuresA });
            const { table } = found!;
            const better = await alignShots(featuresA, featuresB, [table], pauseFrom(0.5), snap, true);
            if (length(better) >= length(shots) * MIN_KEPT) {
                framings.splice(0, framings.length, exact);
                shots = better;
                finest = table;
            }
        }
    }
    if (shots.length) {
        const passages: Passage[] = [];
        for (const shot of shots) {
            const offset = await refine(featuresA, b, shot, framings[shot.zoom]!, ratio, signal);
            passages.push({ first: shot.first * 2, last: shot.last * 2 + 1, shift: Math.round(offset / FRAME), zoom: shot.zoom });
        }
        /** Ressemblance moyenne au-dessus de l'habitude, d'après la meilleure recherche. */
        const alike: Alike = (first, last, shift) => {
            let [sum, count] = [0, 0];
            for (let i = first >> 1; i <= last >> 1; i++) {
                const j = Math.round(i + shift / 2);
                if (i >= featuresA.length || j < 0 || j >= b.images.length) continue;
                sum += finest.excess[i * b.images.length + j]! / finest.deviation;
                count++;
            }
            return count > 0 && sum / count > MIN_ALIKE;
        };
        const exact = snap ? passages : exactEdges(passages, framesOf(allFrames(a)), framesOf(allFrames(b)), alike);
        const pieces = await exactPieces(exact);
        if (pieces.length) return pieces;
        return joinPieces(exact.map(({ first, last, shift, strayStart, strayEnd }) => {
            const piece: Piece = { from: first * FRAME, to: (last + 1) * FRAME, offset: shift * FRAME };
            if (strayStart) piece.earliest = (first + shift + 1.5) * FRAME;
            if (strayEnd) piece.latest = (last + shift - 0.5) * FRAME;
            return piece;
        }));
    }
    if (!single) {
        // Rien de sûr sur la durée : on cherche encore plan par plan.
        const pieces = await exactPieces([]);
        return pieces.length ? pieces : null;
    }
    const offset = await refine(featuresA, b, single, framings[single.zoom]!, ratio, signal);
    const pieces = await exactPieces([{ first: single.first * 2, last: single.last * 2 + 1, shift: Math.round(offset / FRAME), zoom: single.zoom }]);
    return pieces.length ? pieces : [{ from: 0, to: Infinity, offset }];
}

/** Toutes les images dans l'ordre. */
const allFrames = ({ images, between }: Samples): Gray[] => images.flatMap((image, index) => {
    const next = between?.[index];
    return next ? [image, next] : [image];
});

/** Changement d'une image à la suivante, calculé seulement là où il sert. */
function framesOf(images: Gray[]): Frames {
    const whole = fitRect(W / H);
    const features = new Map<number, Float32Array>();
    const featureAt = (index: number) => {
        const known = features.get(index);
        if (known) return known;
        const feature = describe(stretch(images[index]!, whole));
        features.set(index, feature);
        return feature;
    };
    return { count: images.length, change: index => (index > 0 && index < images.length ? 1 - similarity(featureAt(index - 1), featureAt(index)) : 0) };
}

const length = (shots: Shot[]) => shots.reduce((sum, { first, last }) => sum + last - first + 1, 0);
/** Le deuxième passage peut écarter des erreurs du premier, mais pas en perdre la moitié. */
const MIN_KEPT = 0.6;
const MIN_ALIKE = 0.5;
const MIN_GAIN = 1.1;
const FRAMING_SHOTS = 4;
const FRAMING_IMAGES = 6;

/** Cadrage exact des dessins, d'après les plans déjà reconnus ; null si on ne gagne presque rien. */
async function findFraming(run: Pool['run'], featuresA: Float32Array[], b: Samples, shots: Shot[], framings: Framing[], ratio: number): Promise<Framing | null> {
    const longest = [...shots].sort((x, y) => y.last - y.first - (x.last - x.first)).slice(0, FRAMING_SHOTS);
    const pairs = longest.flatMap(shot => Array.from({ length: FRAMING_IMAGES }, (_, k) => {
        const i = shot.first + Math.round(((shot.last - shot.first) * k) / (FRAMING_IMAGES - 1));
        return { feature: featuresA[i]!, image: b.images[i + shot.shift]!, framing: framings[shot.zoom]! };
    }));
    const now = pairs.reduce((sum, { feature, image, framing }) => sum + similarity(feature, describe(frameImage(image, framing, ratio))), 0);
    const { exact } = await run({ kind: 'framing', own: pairs.map(({ feature }) => feature), drawings: pairs.map(({ image }) => image), likely: [], ratio });
    return exact.value > now * MIN_GAIN ? exact.framing : null;
}

const REFINE_IMAGES = 24;
/** On a comparé une image sur deux : l'image juste avant ou juste après est peut-être meilleure. */
async function refine(featuresA: Float32Array[], b: Samples, { first, last, shift }: Shot, framing: Framing, ratio: number, signal: AbortSignal): Promise<number> {
    const picks = Math.min(REFINE_IMAGES, last - first + 1);
    const read = b.video && createReader(b.video, signal);
    const neighbours = async (index: number): Promise<[Gray, Gray] | null> => {
        const [before, after] = [b.between?.[index - 1], b.between?.[index]];
        if (before && after) return [before, after];
        const time = FRAME / 2 + index * STEP;
        if (!read || time - FRAME < 0 || time + FRAME >= b.video!.duration) return null;
        return [await read(time - FRAME), await read(time + FRAME)];
    };
    const totals = [0, 0, 0];
    for (let k = 0; k < picks; k++) {
        const i = first + Math.round(((last - first) * k) / Math.max(1, picks - 1));
        const sides = await neighbours(i + shift);
        if (!sides) continue;
        [sides[0], b.images[i + shift]!, sides[1]].forEach((image, position) => { totals[position]! += similarity(featuresA[i]!, describe(frameImage(image, framing, ratio))); });
    }
    return shift * STEP + (totals.indexOf(Math.max(...totals)) - 1) * (totals.some(Boolean) ? FRAME : 0);
}

/** Place du dessin fixe sur l'image que le visiteur a montrée ; null si rien ne ressort. */
export async function frameStill(picture: CanvasImageSource, width: number, height: number, stillSrc: string): Promise<Framing | null> {
    const shown = createShrinker(width, height)(picture);
    const image = await openImage(stillSrc);
    const pool = createPool(new AbortController().signal);
    try {
        const still = createShrinker(image.naturalWidth, image.naturalHeight)(image);
        const { located } = await pool.run({ images: [shown], framing: { kind: 'whole', zoom: 1, dx: 0, dy: 0 }, ratio: ratioOf(shown), still });
        return located?.framing ?? null;
    } finally {
        pool.close();
    }
}
