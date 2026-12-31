/**
 * Les dessins gardent souvent le montage de l'animation : leurs changements de plan tombent aux mêmes moments, tous avec la même
 * avance. Quand c'est le cas, on sait où va chaque image, même là où rien ne se ressemble : un ciel vide, une feuille blanche.
 */
import { imageAt, middleOf, type Film } from '@/lib/exact-poses';
import { FRAME } from '@/lib/frame-rate';

type Shot = [first: number, last: number];
/** « a » : l'animation, et les premières images de ses plans ; « b » : les dessins. */
export interface Films { a: Film; b: Film; cuts: number[]; drawnCuts: number[] }
/** « offset » : avance des dessins, en secondes. « shots » : images de l'animation entre deux changements de plan communs. */
export interface SameEdit { offset: number; shots: Shot[] }

/** Un changement de plan se trouve à une image près, des deux côtés ; ces paires-là comptent moitié moins. */
const NEAR = 1;
const HALF = 0.5;
/** Images autour d'un changement de plan : des éclairs en donnent plusieurs à la suite, et l'un d'eux tombe toujours juste. */
const AROUND = 12;
/** Mesurés sur 40 vraies paires, dont 34 calages validés : au-dessous, c'est peut-être un hasard. */
const LEAST = 20;
const CLEARLY = 1.8;
const SHARE = 0.45;

/** Changement de plan : son moment, en images de l'anime, et ce qu'il prouve. */
interface Cut { index: number; at: number; weight: number }
function cutsOf({ starts }: Film, cuts: number[]): Cut[] {
    const own = cuts.filter(Boolean).map(index => ({ index, at: starts[index]! / FRAME }));
    return own.map(cut => ({ ...cut, weight: Math.log((2 * AROUND + 1) / Math.min(2 * AROUND + 1, own.filter(({ at }) => Math.abs(at - cut.at) <= AROUND).length)) }));
}

interface Tally { /** Avance des dessins, en images. */ frames: number; note: number; rival: number; share: number }
/** L'avance que le plus de changements de plan ont en commun, et la meilleure note d'une autre. */
function tally(own: Cut[], other: Cut[]): Tally | null {
    const notes = new Map<number, number>();
    for (const cut of own) {
        const best = new Map<number, number>();
        for (const { at, weight } of other) {
            const frames = Math.round(at - cut.at);
            for (let near = -NEAR; near <= NEAR; near++) best.set(frames + near, Math.max(best.get(frames + near) ?? 0, Math.min(cut.weight, weight) * (near ? HALF : 1)));
        }
        for (const [frames, weight] of best) notes.set(frames, (notes.get(frames) ?? 0) + weight);
    }
    if (!notes.size) return null;
    const [frames, note] = [...notes].reduce((top, entry) => (entry[1] > top[1] ? entry : top));
    const total = (cuts: Cut[]) => cuts.reduce((sum, { weight }) => sum + weight, 0);
    return { frames, note, rival: Math.max(0, ...[...notes].filter(([value]) => Math.abs(value - frames) > 4).map(([, value]) => value)), share: note / Math.min(total(own), total(other)) };
}

/** Null si les dessins n'ont pas le montage de l'animation, ou si on n'en est pas sûr. */
export function sameEdit({ a, b, cuts, drawnCuts }: Films): SameEdit | null {
    const [own, other] = [cutsOf(a, cuts), cutsOf(b, drawnCuts)];
    const found = tally(own, other);
    if (!found || found.note < Math.max(LEAST, found.rival * CLEARLY) || found.share < SHARE) return null;
    const pairs = own.flatMap(cut => {
        const same = other.find(({ at }) => Math.abs(at - cut.at - found.frames) < NEAR / 2);
        return same ? [{ cut, same, gap: (same.at - cut.at) * FRAME }] : [];
    });
    const offset = pairs.map(({ gap }) => gap).sort((x, y) => x - y)[pairs.length >> 1];
    if (offset === undefined) return null;
    // Avant le premier changement commun et après le dernier, le plan continue jusqu'à un changement d'un seul côté, qui n'a pas de paire.
    const isLone = ({ at }: Cut, toward: 1 | -1, cuts: Cut[]) => !cuts.some(cut => Math.abs(cut.at - at - toward * found.frames) <= NEAR + 0.5);
    const lone = [...own.filter(cut => isLone(cut, 1, other)).map(({ at }) => at), ...other.filter(cut => isLone(cut, -1, own)).map(({ at }) => at - found.frames)].map(at => at * FRAME);
    const [head, tail] = [a.starts[pairs[0]!.cut.index]!, a.starts[pairs.at(-1)!.cut.index]!];
    const [from, to] = [Math.max(-offset, ...lone.filter(time => time < head)), Math.min(b.starts.at(-1)! - offset, ...lone.filter(time => time > tail))];
    const inside = (_: unknown, image: number) => middleOf(a, image) > from && middleOf(a, image) < to;
    const [first, last] = [a.images.findIndex(inside), a.images.findLastIndex(inside)];
    const starts = [first, ...pairs.map(({ cut }) => cut.index).filter(index => index > first && index <= last)];
    return { offset, shots: starts.map((start, at): Shot => [start, (starts[at + 1] ?? last + 1) - 1]) };
}

/** Écart d'un dessin avec celui du montage commun, au-delà duquel la recherche s'est perdue. Dans les calages validés, des dessins à leur propre rythme restent à moins de 10. */
export const LOST = 12;
/** Part des images trouvées qui doivent suivre ce montage pour qu'on s'y fie. */
const AGREE = 0.3;

const within = ([first, last]: Shot, image: number) => image >= first && image <= last;
/** Dessin de cette image avec ce montage. */
export const drawingIn = ({ offset }: SameEdit, { a, b }: Pick<Films, 'a' | 'b'>, image: number): number => imageAt(b, middleOf(a, image) + offset);
/** Plan commun où se trouve cette image. */
export const commonShot = ({ shots }: SameEdit, image: number): Shot | undefined => shots.find(shot => within(shot, image));

/**
 * Dessins de chaque image, remis dans le montage commun : un plan où la recherche s'est perdue le suit en entier, et un trou est
 * comblé. Un plan qui a seulement son propre rythme ne bouge pas. « keeps » : plans à ne pas toucher. « sure » : tous les autres suivent ce montage, à l'image près.
 */
export function followEdit(edit: SameEdit, films: Pick<Films, 'a' | 'b'>, drawings: number[], keeps: (shot: Shot) => boolean = () => false, sure = false): number[] {
    const now = [...drawings];
    for (const shot of edit.shots) {
        if (keeps(shot)) continue;
        const images = Array.from({ length: shot[1] - shot[0] + 1 }, (_, at) => shot[0] + at);
        const drift = images.map(image => (drawings[image]! < 0 ? null : drawings[image]! - drawingIn(edit, films, image)));
        const isLost = sure || drift.every(value => value === null) || drift.some(value => value !== null && Math.abs(value) > LOST);
        images.forEach((image, at) => {
            if (!isLost && drift[at] !== null) return;
            // Dans un trou, on glisse d'un bord à l'autre.
            const [left, right] = [drift.findLastIndex((value, index) => index < at && value !== null), drift.findIndex((value, index) => index > at && value !== null)];
            const [from, to] = [drift[left] ?? drift[right] ?? 0, drift[right] ?? drift[left] ?? 0];
            const slide = isLost ? 0 : left < 0 || right < 0 ? from : from + (to - from) * (at - left) / (right - left);
            now[image] = Math.min(films.b.images.length - 1, Math.max(0, drawingIn(edit, films, image) + Math.round(slide)));
        });
    }
    return now;
}

/** Pareil après l'analyse, si une bonne part de ce qu'elle a trouvé suit déjà ce montage. */
export function followFound(films: Films, drawings: number[]): number[] {
    const edit = sameEdit(films);
    if (!edit) return drawings;
    const found = edit.shots.flatMap(([first, last]) => drawings.slice(first, last + 1).flatMap((drawing, at) => (drawing < 0 ? [] : [Math.abs(drawing - drawingIn(edit, films, first + at))])));
    return found.length && found.filter(gap => gap <= LOST).length >= found.length * AGREE ? followEdit(edit, films, drawings) : drawings;
}
