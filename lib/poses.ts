/**
 * Trouve le dessin exact de chaque image, à la vraie cadence des deux vidéos. Une pose peut durer
 * trois images d'un côté et une seule de l'autre, et la caméra des dessins ne bouge pas toujours
 * comme celle de l'animation : on cherche ensemble la bonne image et le glissement du cadrage.
 */
import { ANGLES, CELL, contoursFor } from '@/lib/contours';
import { products } from '@/lib/dot';
import { frameImage, type Framing, type Gray } from '@/lib/framing';

/** Assez fin pour distinguer deux poses voisines. */
export const FINE = { width: 192, height: 108 };
const COLS = FINE.width / CELL;
const ROWS = FINE.height / CELL;
const LENGTH = COLS * ROWS * ANGLES;

/** Images essayées de chaque côté de celle que la première recherche a trouvée. */
export const REACH = 8;
const SPAN = 2 * REACH + 1;
/** Glissement du cadrage essayé, en cases. */
const SLIDE_X = 7;
const SLIDE_Y = 3;
const WIDE = 2 * SLIDE_X + 1;
const TALL = 2 * SLIDE_Y + 1;
const SLIDES = WIDE * TALL;

/** Le décor des dessins est souvent à peine tracé : le renforcer autant que les personnages tromperait la recherche. */
const FINISHED = 0.03;
const DRAWN = 0.2;

const contours = contoursFor({ ...FINE, first: CELL / 2, reach: 4, around: 12 });

export interface DescribeJob { kind: 'describe'; images: Gray[]; framing: Framing; ratio: number; drawn: boolean }
export const describePoses = ({ images, framing, ratio, drawn }: DescribeJob): Float32Array[] =>
    images.map(image => contours(frameImage(image, framing, ratio, FINE), drawn ? DRAWN : FINISHED));

/** Sommes et sommes des carrés depuis le coin, pour connaître celles de n'importe quel rectangle. */
interface Sums { plain: Float64Array; square: Float64Array }
function sumsOf(feature: Float32Array): Sums {
    const plain = new Float64Array((COLS + 1) * (ROWS + 1));
    const square = new Float64Array((COLS + 1) * (ROWS + 1));
    for (let row = 0; row < ROWS; row++) {
        let [line, lineSquare] = [0, 0];
        for (let col = 0; col < COLS; col++) {
            for (let k = (row * COLS + col) * ANGLES, end = k + ANGLES; k < end; k++) { line += feature[k]!; lineSquare += feature[k]! ** 2; }
            const at = (row + 1) * (COLS + 1) + col + 1;
            plain[at] = plain[at - COLS - 1]! + line;
            square[at] = square[at - COLS - 1]! + lineSquare;
        }
    }
    return { plain, square };
}
const within = (sums: Float64Array, x: number, y: number, width: number, height: number) => {
    const [top, bottom] = [y * (COLS + 1) + x, (y + height) * (COLS + 1) + x];
    return sums[bottom + width]! - sums[bottom]! - sums[top + width]! + sums[top]!;
};

/** Zone commune quand « b » a glissé de quelques cases : son coin dans chaque image, et sa taille. */
interface Zone { ax: number; ay: number; bx: number; by: number; width: number; height: number }
const zoneOf = (dx: number, dy: number): Zone => ({ ax: Math.max(0, -dx), ay: Math.max(0, -dy), bx: Math.max(0, dx), by: Math.max(0, dy), width: COLS - Math.abs(dx), height: ROWS - Math.abs(dy) });
const ZONES = Array.from({ length: SLIDES }, (_, s) => zoneOf(s % WIDE - SLIDE_X, Math.floor(s / WIDE) - SLIDE_Y));

/** Ressemblance de -1 à 1 de deux zones de même taille, d'après la somme de leurs produits, leurs sommes et celles de leurs carrés. */
function cosine(product: number, count: number, sumA: number, squareA: number, sumB: number, squareB: number): number {
    return (product - sumA * sumB / count) / (Math.sqrt(Math.max(0, (squareA - sumA * sumA / count) * (squareB - sumB * sumB / count))) + 1e-3);
}

/** Ressemblance de deux images rangées à ces places (voir lib/dot.ts), sur leur zone commune. */
function alike(a: number, sumsA: Sums, b: number, sumsB: Sums, { ax, ay, bx, by, width, height }: Zone): number {
    const product = products().dot(a + (ay * COLS + ax) * ANGLES, b + (by * COLS + bx) * ANGLES, width * ANGLES, height, (COLS - width) * ANGLES);
    return cosine(product, width * height * ANGLES,
        within(sumsA.plain, ax, ay, width, height), within(sumsA.square, ax, ay, width, height),
        within(sumsB.plain, bx, by, width, height), within(sumsB.square, bx, by, width, height));
}

export interface ScoreJob {
    kind: 'score';
    /** Image entière, puis ce qui y bouge. */
    a: [Float32Array[], Float32Array[]];
    b: [Float32Array[], Float32Array[]];
    /** Place dans « b » de l'image du milieu, pour chaque image de « a ». */
    middle: number[];
    /** Glissement déjà connu, pour chaque image de « a » ; sinon ils sont tous essayés, une image sur deux. */
    slides?: number[];
}

/** Note de chaque image de « b » proche, pour chaque glissement ; NaN là où rien n'a été essayé. */
export function scorePoses({ a, b, middle, slides }: ScoreJob): Float32Array {
    const scores = new Float32Array(middle.length * SPAN * SLIDES).fill(NaN);
    const [sumsA, sumsB] = [a.map(list => list.map(sumsOf)), b.map(list => list.map(sumsOf))];
    const places = products().load([...a, ...b].flat());
    const [n, m] = [a[0].length, b[0].length];
    middle.forEach((center, i) => {
        const known = slides?.[i];
        for (let d = 0; d < SPAN; d += known === undefined ? 2 : 1) {
            const j = center + d - REACH;
            if (j < 0 || j >= m) continue;
            for (let s = 0; s < SLIDES; s++) {
                if (known !== undefined && (Math.abs(s % WIDE - known % WIDE) > 1 || Math.abs(Math.floor(s / WIDE) - Math.floor(known / WIDE)) > 1)) continue;
                let score = 0;
                for (let k = 0; k < 2; k++) score += alike(places[k * n + i]!, sumsA[k]![i]!, places[2 * n + k * m + j]!, sumsB[k]![j]!, ZONES[s]!);
                scores[(i * SPAN + d) * SLIDES + s] = score;
            }
        }
    });
    return scores;
}

/** Note d'une image avec le dessin à « step » images de celui du milieu ; null s'il n'a pas été noté. */
export function noteIn(scores: Float32Array, index: number, step: number): number | null {
    if (Math.abs(step) > REACH) return null;
    const start = (index * SPAN + step + REACH) * SLIDES;
    let best = -Infinity;
    for (let at = start; at < start + SLIDES; at++) if (scores[at]! > best) best = scores[at]!;
    return best === -Infinity ? null : best;
}

/** Meilleure note d'un même cadrage pour chaque groupe de « size » images notées. */
export function bestOf(scores: Float32Array, size: number): number[] {
    return Array.from({ length: scores.length / (size * SPAN * SLIDES) }, (_, group) => {
        let top = 0;
        for (let s = 0; s < SLIDES; s++) {
            let sum = 0;
            for (let i = group * size; i < (group + 1) * size; i++) {
                let best = 0;
                for (let d = 0; d < SPAN; d++) best = Math.max(best, scores[(i * SPAN + d) * SLIDES + s]! || 0);
                sum += best;
            }
            top = Math.max(top, sum / size);
        }
        return top;
    });
}

const CUT = 0.35;
const still = SLIDE_Y * WIDE + SLIDE_X;
/** Une image se compare à plusieurs voisines : ses deux sommes ne sont faites qu'une fois. */
const knownTotals = new WeakMap<Float32Array, [number, number]>();
function totalsOf(feature: Float32Array): [number, number] {
    const known = knownTotals.get(feature);
    if (known) return known;
    let [plain, square] = [0, 0];
    // Ligne par ligne, comme dans « sumsOf » : l'arrondi est le même.
    for (let start = 0; start < LENGTH; start += COLS * ANGLES) {
        let [line, lineSquare] = [0, 0];
        for (let k = start; k < start + COLS * ANGLES; k++) { line += feature[k]!; lineSquare += feature[k]! ** 2; }
        plain += line;
        square += lineSquare;
    }
    knownTotals.set(feature, [plain, square]);
    return [plain, square];
}
export function resemblance(a: Float32Array, b: Float32Array): number {
    const [placeA, placeB] = products().load([a, b]) as [number, number];
    return cosine(products().dot(placeA, placeB, COLS * ANGLES, ROWS, 0), LENGTH, ...totalsOf(a), ...totalsOf(b));
}

/** Ressemblance de chaque image avec celle d'avant. */
export const linksOf = (features: Float32Array[]): number[] => features.map((feature, index) => (index ? resemblance(features[index - 1]!, feature) : 1));

/** Premières images de chaque plan. « shy » : trouve aussi un changement moins net, quand rien n'y ressemble à côté (des dessins ont souvent un même cadre). « below » : ressemblance au-dessous de laquelle il compte. */
export const cutsOf = (features: Float32Array[], shy = false): number[] => cutsIn(linksOf(features), shy);
export function cutsIn(same: number[], shy = false, below = SHY_CUT): number[] {
    const alone = (value: number, index: number) => shy && value < below && value < Math.min(...same.slice(Math.max(0, index - 12), index), ...same.slice(index + 1, index + 13)) - APART;
    return same.flatMap((value, index) => ((value < CUT && value === Math.min(...same.slice(Math.max(0, index - 3), index + 4))) || alone(value, index) ? [index] : []));
}

const FLASH = 3;
const SAME_SHOT = 0.7;
/** Vrai si le plan reprend juste après : une à trois images de flash ne sont pas un changement de plan. */
export const isFlash = (features: Float32Array[], cut: number): boolean => cut > 0
    && features.slice(cut + 1, cut + 1 + FLASH).some(feature => resemblance(features[cut - 1]!, feature) >= SAME_SHOT);
const SHY_CUT = 0.7;
const APART = 0.1;

/** Ce qui bouge : l'image moins la moyenne de ses voisines du même plan. */
export function motionOf(features: Float32Array[], cuts: number[]): Float32Array[] {
    const edges = [0, ...cuts, features.length];
    const result: Float32Array[] = [];
    for (let k = 0; k + 1 < edges.length; k++) {
        const [start, end] = [edges[k]!, edges[k + 1]!];
        const sum = new Float64Array(LENGTH);
        let [from, to] = [start, start];
        for (let index = start; index < end; index++) {
            for (; to < Math.min(end, index + REACH + 1); to++) { const added = features[to]!; for (let i = 0; i < LENGTH; i++) sum[i] = sum[i]! + added[i]!; }
            for (; from < index - REACH; from++) { const removed = features[from]!; for (let i = 0; i < LENGTH; i++) sum[i] = sum[i]! - removed[i]!; }
            const [feature, moving] = [features[index]!, new Float32Array(LENGTH)];
            for (let i = 0; i < LENGTH; i++) moving[i] = feature[i]! - sum[i]! / (to - from);
            result.push(moving);
        }
    }
    return result;
}

/** Prix d'un cran de glissement : la caméra bouge doucement, sauf d'un plan à l'autre. */
const SLIDE_COST = 0.4;
const FAST_COST = 0.15;
const FAST = 2;
const NEW_SHOT_COST = 0.4;
const MAX_SKIP = 3;
/** Prix d'une image où les dessins n'avancent pas comme l'animation. Ferme : sans raison claire, chacun avance d'une image. */
export const STEADY = 0.15;
/** Prix d'une pose qui change d'un seul côté : les deux changent ensemble. */
export const TOGETHER = 0.6;
/** Presque libre : pour savoir si un plan a ses dessins, pas lesquels montrer. */
export const LOOSE = 0.01;

/** Glissements voisins, à « reach » crans au plus, et leur distance. */
function neighbours(reach: number): { slide: number; far: number }[][] {
    return Array.from({ length: SLIDES }, (_, s) => Array.from({ length: SLIDES }, (__, slide) => ({
        slide, far: Math.max(Math.abs((slide % WIDE) - (s % WIDE)), Math.abs(Math.floor(slide / WIDE) - Math.floor(s / WIDE))),
    })).filter(({ far }) => far <= reach));
}

/** Glissement le plus probable pour chaque image notée ; « fresh » : première image d'un plan. */
export function slidesOf(scores: Float32Array, fresh: boolean[]): number[] {
    const near = neighbours(FAST);
    const back: Int16Array[] = [];
    let totals = new Float64Array(SLIDES);
    fresh.forEach((start, i) => {
        const next = new Float64Array(SLIDES);
        const from = new Int16Array(SLIDES);
        const free = totals.indexOf(Math.max(...totals));
        for (let s = 0; s < SLIDES; s++) {
            let best = 0;
            for (let d = 0; d < SPAN; d++) best = Math.max(best, scores[(i * SPAN + d) * SLIDES + s]! || 0);
            let top = start ? totals[free]! - NEW_SHOT_COST : -Infinity;
            from[s] = free;
            for (const { slide, far } of near[s]!) {
                const total = totals[slide]! - far * FAST_COST;
                if (total > top) { top = total; from[s] = slide; }
            }
            next[s] = top + best;
        }
        totals = next;
        back.push(from);
    });
    let s = totals.reduce((top, total, at) => (total > totals[top]! ? at : top), still);
    const path: number[] = [];
    for (let i = fresh.length - 1; i >= 0; i--) { path.unshift(s); s = back[i]![s]!; }
    return path;
}

/** Ce qu'on attend du rythme. */
interface Pace {
    /** Prix d'une image où les dessins n'avancent pas d'une image. */
    uneven: number;
    /** Prix d'un changement de pose d'un seul côté. */
    apart: number;
    /** Changement depuis l'image d'avant, de 0 à 1 ; pour « b », selon le nombre d'images passées. */
    a: number[];
    b: number[][];
}

/** Changement de pose, de 0 (image tenue) à 1. */
const changeOf = (before: Float32Array | undefined, after: Float32Array) => (before ? Math.min(1, Math.max(0, 1 - resemblance(before, after) - STILL_NOISE) / NEW_POSE) : 1);
const STILL_NOISE = 0.01;
const NEW_POSE = 0.3;
const changesOf = (features: Float32Array[], skip: number): number[] => features.map((feature, index) => (skip ? changeOf(features[index - skip], feature) : 0));
export const paceOf = (a: Float32Array[], b: Float32Array[]): Pick<Pace, 'a' | 'b'> => ({ a: changesOf(a, 1), b: Array.from({ length: MAX_SKIP + 1 }, (_, skip) => changesOf(b, skip)) });

export interface Pose { /** Image de « b ». */ index: number; score: number }

/** Dessins permis pour une image, bornes comprises, quand le visiteur a montré le bon. */
export type Fixed = ([number, number] | undefined)[];

/** Meilleure suite : les dessins avancent toujours, mais chacun dure le temps qu'il veut. */
export function followPoses(scores: Float32Array, middle: number[], fresh: boolean[], min: number, max: number, pace: Pace, fixed: Fixed = []): Pose[] {
    const count = middle.length;
    const near = neighbours(1);
    const back: Int32Array[] = [];
    let totals = new Float64Array(SPAN * SLIDES);
    for (let i = 0; i < count; i++) {
        const next = new Float64Array(SPAN * SLIDES).fill(-Infinity);
        const from = new Int32Array(SPAN * SLIDES).fill(-1);
        const moved = i ? middle[i]! - middle[i - 1]! : 0;
        const only = fixed[i];
        /** Meilleur état d'avant pour chaque image de « b », quel que soit son cadrage. */
        const free = fresh[i] && i ? Array.from({ length: SPAN }, (_, d) => {
            let top = d * SLIDES;
            for (let state = top; state < (d + 1) * SLIDES; state++) if (totals[state]! > totals[top]!) top = state;
            return top;
        }) : null;
        for (let d = 0; d < SPAN; d++) {
            const j = middle[i]! + d - REACH;
            if (j < (only?.[0] ?? min) || j > (only?.[1] ?? max)) continue;
            for (let s = 0; s < SLIDES; s++) {
                const state = d * SLIDES + s;
                const score = scores[i * SPAN * SLIDES + state]!;
                if (Number.isNaN(score)) continue;
                if (i === 0) { next[state] = score; continue; }
                let top = -Infinity;
                for (let skip = 0; skip <= (free ? SPAN : MAX_SKIP); skip++) {
                    const before = d + moved - skip;
                    if (before < 0 || before >= SPAN) continue;
                    const cost = (skip === 1 ? 0 : pace.uneven) + (pace.apart && skip <= MAX_SKIP ? pace.apart * Math.abs(pace.a[i]! - pace.b[skip]![j]!) : 0);
                    if (free && totals[free[before]!]! - NEW_SHOT_COST - cost > top) { top = totals[free[before]!]! - NEW_SHOT_COST - cost; from[state] = free[before]!; }
                    if (skip > MAX_SKIP) continue;
                    for (const { slide, far } of near[s]!) {
                        const total = totals[before * SLIDES + slide]! - far * SLIDE_COST - cost;
                        if (total > top) { top = total; from[state] = before * SLIDES + slide; }
                    }
                }
                next[state] = top + score;
            }
        }
        totals = next;
        back.push(from);
    }
    let state = totals.reduce((top, total, at) => (total > totals[top]! ? at : top), 0);
    if (!Number.isFinite(totals[state])) return [];
    const path: Pose[] = [];
    for (let i = count - 1; i >= 0; i--) {
        path.unshift({ index: middle[i]! + Math.floor(state / SLIDES) - REACH, score: scores[i * SPAN * SLIDES + state]! });
        state = back[i]![state]!;
    }
    return path;
}

export const wholeFraming: Framing = { kind: 'whole', zoom: 1, dx: 0, dy: 0 };
