/**
 * Contours des images et comparaison de toutes celles d'une vidéo avec toutes celles de l'autre.
 * C'est le gros du calcul : il se fait à côté de la page, sur plusieurs cœurs (voir lib/edges-pool.ts).
 */
import type { Table } from '@/lib/align-shots';
import { contoursFor } from '@/lib/contours';
import { products } from '@/lib/dot';
import { bestFraming, frameImage, H, W, type Fit, type Framing, type Gray } from '@/lib/framing';

export const MIN_OVERLAP = 8;
/** Seuils mesurés sur de vrais clips : au-dessous, deux clips sans rapport peuvent se ressembler. */
const MIN_SCORE = 6;
const MIN_LEAD = 2.5;

const contours = contoursFor({ width: W, height: H, first: 1, reach: 2, around: 6 });
/** Un trait plus faible ne compte presque pas. */
const FLOOR = 0.03;

/** Contours de l'image, sans leur moyenne, à la même échelle pour toutes. */
export function describe(image: Float32Array): Float32Array {
    const result = contours(image, FLOOR);
    const mean = result.reduce((sum, value) => sum + value, 0) / result.length;
    let norm = 0;
    for (let i = 0; i < result.length; i++) {
        result[i] = result[i]! - mean;
        norm += result[i]! ** 2;
    }
    norm = Math.sqrt(norm) + 1e-6;
    for (let i = 0; i < result.length; i++) result[i] = result[i]! / norm;
    return result;
}

/** Quatre sommes à la fois : le processeur les avance ensemble. */
export function similarity(a: Float32Array, b: Float32Array): number {
    let [s0, s1, s2, s3] = [0, 0, 0, 0];
    for (let i = 0; i < a.length; i += 4) {
        s0 += a[i]! * b[i]!;
        s1 += a[i + 1]! * b[i + 1]!;
        s2 += a[i + 2]! * b[i + 2]!;
        s3 += a[i + 3]! * b[i + 3]!;
    }
    return s0 + s1 + s2 + s3;
}

/** Images comparées à la fois : toutes ensemble, elles prendraient trop de mémoire. */
const BLOCK = 256;
/** Ressemblance de chaque image avec chacune de l'autre vidéo. */
function similarities(a: Float32Array[], b: Float32Array[]): Float32Array {
    const scores = new Float32Array(a.length * b.length);
    const { load, dot } = products();
    for (let from = 0; from < a.length; from += BLOCK) {
        for (let start = 0; start < b.length; start += BLOCK) {
            const rows = a.slice(from, from + BLOCK);
            const places = load([...rows, ...b.slice(start, start + BLOCK)]);
            const others = places.slice(rows.length);
            rows.forEach((row, i) => others.forEach((place, j) => { scores[(from + i) * b.length + start + j] = dot(places[i]!, place, row.length, 1, 0); }));
        }
    }
    return scores;
}

export const describeAll = (images: Gray[], framing: Framing, ratio: number) => images.map(image => describe(frameImage(image, framing, ratio)));

/** Contours d'images de l'animation, et le dessin de chacune ; « likely » : cadrages les plus probables. */
export interface FramingJob { kind: 'framing'; own: Float32Array[]; drawings: Gray[]; likely: Framing[]; ratio: number }
/** Ressemblance avec chaque cadrage probable, puis le cadrage exact. */
export interface FoundFraming { likely: number[]; exact: Fit }

/** Cadrage pour lequel ces dessins tombent sur leur image. */
export function searchFraming({ own, drawings, likely, ratio }: FramingJob): FoundFraming {
    const score = (framing: Framing) => drawings.reduce((sum, drawing, at) => sum + similarity(own[at]!, describe(frameImage(drawing, framing, ratio))), 0);
    return { likely: likely.map(score), exact: bestFraming(score) };
}

export interface Found {
    /** Meilleur décalage de « b » par rapport à « a », en nombre d'échantillons. */
    shift: number;
    sure: boolean;
    table: Table;
}

export function search(a: Float32Array[], b: Float32Array[]): Found {
    const [n, m] = [a.length, b.length];
    const scores = similarities(a, b);
    const rows = new Float64Array(n);
    const columns = new Float64Array(m);
    let mean = 0;
    for (let i = 0; i < n; i++) {
        for (let j = 0; j < m; j++) {
            const value = scores[i * m + j]!;
            rows[i] = rows[i]! + value / m;
            columns[j] = columns[j]! + value / n;
            mean += value / (n * m);
        }
    }
    // Certaines images ressemblent un peu à tout : on ne garde que ce qui dépasse l'habitude.
    let variance = 0;
    for (let i = 0; i < n; i++) {
        for (let j = 0; j < m; j++) {
            const value = scores[i * m + j]! - rows[i]! - columns[j]! + mean;
            scores[i * m + j] = value;
            variance += value ** 2 / (n * m);
        }
    }
    const overlap = Math.min(MIN_OVERLAP, n, m);
    const totals: { shift: number; score: number }[] = [];
    for (let shift = overlap - n; shift <= m - overlap; shift++) {
        const first = Math.max(0, -shift);
        const last = Math.min(n, m - shift);
        let sum = 0;
        for (let i = first; i < last; i++) sum += scores[i * m + i + shift]!;
        totals.push({ shift, score: sum / Math.sqrt((last - first) * variance) });
    }
    const best = totals.reduce((top, item) => (item.score > top.score ? item : top));
    const second = Math.max(0.1, ...totals.filter(item => Math.abs(item.shift - best.shift) > 6).map(item => item.score));
    return { shift: best.shift, sure: best.score >= MIN_SCORE && best.score / second >= MIN_LEAD, table: { excess: scores, deviation: Math.sqrt(variance) || 1 } };
}
