/** Cherche les dessins d'un morceau de l'animation, d'après les images que le visiteur a montrées. */
import { describe, similarity } from '@/lib/edges';
import type { SearchAnswer, SearchJob } from '@/lib/edges-solve';
import { FRAME } from '@/lib/exact-edges';
import { drawingsOf, imageAt, lookAt, middleOf, type Film, type Look, type Run } from '@/lib/exact-poses';
import { bestFraming, frameImage, likelyFramings, ratioOf, type Framing, type Gray } from '@/lib/framing';
import { cutsOf, REACH, wholeFraming, type Fixed } from '@/lib/poses';

export interface Point { image: number; drawing: number }
/** Montré par le visiteur ; « slack » : de combien de dessins il a pu se tromper. */
export interface Shown extends Point { slack: number }
/** Première et dernière image. */
export type Shot = [first: number, last: number];

export interface Scene {
    a: Film;
    b: Film;
    /** Première image de chaque plan de l'animation. */
    cuts: number[];
    run: Run & { search: (job: SearchJob) => Promise<SearchAnswer> };
}

/** Voisines de l'image montrée, au même écart : une seule paire pourrait tromper sur le cadrage. */
const AROUND = [0, 0, -4, 4, -9, 9];
const MIN_GAIN = 1.05;

/** Cadrage des dessins pour lequel ils tombent sur l'animation, d'après des images dont on connaît le dessin. */
export async function framingOf({ a, b }: Scene, [first, last]: Shot, points: Point[]): Promise<Framing> {
    const pairs = points.flatMap(({ image, drawing }) => AROUND.map(step => ({ image: image + step, drawing: drawing + step })))
        .filter(({ image, drawing }) => image >= first && image <= last && drawing >= 0 && drawing < b.images.length);
    const ratio = ratioOf(a.images[first]!);
    const own = pairs.map(({ image }) => describe(frameImage(a.images[image]!, wholeFraming, ratio)));
    const score = async (framing: Framing) => {
        await new Promise(resolve => setTimeout(resolve));
        return pairs.reduce((sum, { drawing }, at) => sum + similarity(own[at]!, describe(frameImage(b.images[drawing]!, framing, ratio))), 0);
    };
    let best = { framing: wholeFraming, value: -Infinity };
    for (const framing of likelyFramings(ratioOf(b.images[points[0]!.drawing]!), ratio)) {
        const value = await score(framing);
        if (value > best.value) best = { framing, value };
    }
    const exact = await bestFraming(score);
    return exact.value > best.value * MIN_GAIN ? exact.framing : best.framing;
}

/** Contours gardés d'un calcul à l'autre : le même morceau est relu plusieurs fois. */
function remember({ a, b, run }: Scene, framing: Framing, ratio: number): Look {
    const known = { a: new Map<number, Float32Array>(), b: new Map<number, Float32Array>() };
    const look = lookAt(a, b, framing, ratio, run);
    return async (side, first, last) => {
        const all = Array.from({ length: last - first + 1 }, (_, index) => first + index);
        const missing = all.filter(index => !known[side].has(index));
        if (missing.length) {
            const [from, to] = [missing[0]!, missing.at(-1)!];
            (await look(side, from, to)).forEach((feature, index) => known[side].set(from + index, feature));
        }
        return all.map(index => known[side].get(index)!);
    };
}

/** Différence locale, de 0 à 1, au-dessous de laquelle deux images sont la même : une bouche qui bouge dépasse déjà, le grain de la vidéo non. */
const SAME = 0.03;
const CELL = 8;
/** Une pose tenue plus longtemps ne se suit pas jusqu'au bout. */
const MAX_HELD = 24;

/** La même image, sans la moindre petite zone qui change. */
function isSame({ data: x, width, height }: Gray, { data: y }: Gray): boolean {
    const [columns, rows] = [Math.floor(width / CELL), Math.floor(height / CELL)];
    for (let row = 0; row < rows; row++) {
        for (let column = 0; column < columns; column++) {
            let sum = 0;
            for (let line = 0; line < CELL; line++) {
                for (let i = (row * CELL + line) * width + column * CELL, end = i + CELL; i < end; i++) sum += Math.abs(x[i]! - y[i]!);
            }
            if (sum > SAME * 255 * CELL * CELL) return false;
        }
    }
    return true;
}

/** Première et dernière image identiques à celle-ci, de proche en proche. */
export function heldAround({ images }: Film, at: number, [lowest, highest]: Shot = [0, images.length - 1]): Shot {
    const same = (index: number) => index >= lowest && index <= highest && Math.abs(index - at) <= MAX_HELD && isSame(images[at]!, images[index]!);
    let [first, last] = [at, at];
    while (same(first - 1)) first--;
    while (same(last + 1)) last++;
    return [first, last];
}

/** Un dessin ne peut pas avancer plus vite que ça : au-delà, les deux points se contredisent. */
const MAX_SKIP = 3;
/** Le chemin trouvé touche le bord de la zone cherchée : on recommence autour de lui. */
const MAX_TURNS = 5;
/** Note au-dessous de laquelle un plan n'a pas de dessin, quand le visiteur en a montré un. */
const FAINT = 0.05;
/** Changer d'écart demande une vraie preuve, pas un dessin d'à côté qui ressemble un peu mieux ; moins forte entre deux plans. */
const SHIFT_COST = 12;
const CUT_COST = 4;
/** Prix de chaque image d'écart avec ce qui est montré, et son maximum : sur un long plan, une petite ressemblance trompeuse s'additionne. */
const DRIFT_COST = 0.03;
const MAX_DRIFT = 0.1;
/** Pareil quand il a montré ce dessin avec soin. */
const FIRM_COST = 0.08;
/** Prix de chaque dessin d'écart, sur une image montrée avec soin. */
const AWAY_COST = 2;
/** Un seul dessin de différence n'est pas une erreur : les deux vidéos ne changent pas toujours d'image au même instant. */
export const CAREFUL = 1;
/** Note d'un dessin hors de portée. */
const UNKNOWN = -0.5;

/** Les dessins continuent-ils avant le début, et après la fin ? */
export type Open = [before: boolean, after: boolean];
/** Moments connus des deux vidéos. */
export type Knot = [a: number, b: number];
/** Image et dessin montrés, les images identiques à chacun, et les dessins possibles s'il s'est un peu trompé. */
interface Pose extends Shown { own: Shot; held: Shot; near: Shot }
interface Aligned {
    drawings: number[];
    /** Note d'une image avec ce dessin. */
    noteOf: (index: number, drawing: number) => number | null;
}
/** Écart attendu, en secondes. « firm » : montré avec soin. « side » : de ce côté, le morceau voisin a déjà cet écart. */
export interface Start { offset: number; firm?: boolean; side?: 'before' | 'after' }
export interface Followed {
    /** Chemin fin : chaque dessin là où il ressemble le plus. */
    fine: number[];
    /**
     * Chemin droit : les dessins avancent comme l'animation, et leur écart ne change que contre une vraie preuve. Presque tous les
     * vrais dessins sont ainsi. « ends » : écart au début et à la fin. null si les images montrées le contredisent.
     */
    straight: { drawings: number[]; ends: [number, number] } | null;
    /** Ce que le chemin fin gagne en ressemblance, en tout. */
    gain: number;
}

/** Moment de la deuxième vidéo, à vitesse normale avant et après les moments connus, régulière entre eux. */
export function placeOf(knots: Knot[], time: number): number {
    const after = knots.findIndex(([from]) => from > time);
    if (after <= 0) {
        const [from, to] = after ? knots.at(-1)! : knots[0]!;
        return to + time - from;
    }
    const [left, right] = [knots[after - 1]!, knots[after]!];
    return left[1] + (time - left[0]) / (right[0] - left[0]) * (right[1] - left[1]);
}

/** Nombre de dessins entre celui-ci et une pose tenue. */
export const awayFrom = (held: Shot, drawing: number) => Math.max(0, held[0] - drawing, drawing - held[1]);
const topOf = (values: number[]) => values.reduce((best, value, at) => (value > values[best]! ? at : best), 0);

/** Tout ce qu'il faut pour chercher les dessins d'un morceau. */
export class PartSearch {
    #scene: Scene;
    #framing: Framing;
    #ratio: number;
    #look: Look;

    constructor(scene: Scene, framing: Framing) {
        this.#scene = scene;
        this.#framing = framing;
        this.#ratio = ratioOf(scene.a.images[0]!);
        this.#look = remember(scene, framing, this.#ratio);
    }

    /** Dessins d'un morceau, d'après des moments connus ; « fixed » : ceux que le visiteur a montrés. */
    async #along([first, last]: Shot, knots: Knot[], open: Open, fixed?: Fixed[]): Promise<Aligned> {
        const { a, b, run } = this.#scene;
        let middle = Array.from({ length: last - first + 1 }, (_, index) => imageAt(b, placeOf(knots, middleOf(a, first + index))));
        const [low, high] = await this.#limits(middle, knots, open);
        const known: Aligned['noteOf'][] = [];
        for (let turn = 1; ; turn++) {
            middle = middle.map(drawing => Math.min(high, Math.max(low, drawing)));
            const [min, max] = [Math.max(low, Math.min(...middle) - REACH), Math.min(high, Math.max(...middle) + REACH)];
            const { path, noteOf, drawings } = await drawingsOf({ first, middle, min, max, zoom: 0 }, a, b, [this.#framing], this.#ratio, run, { look: this.#look, shy: true, ...(fixed && { fixed, floor: FAINT }) });
            known.push(noteOf);
            const stuck = path.some((drawing, index) => Math.abs(drawing - middle[index]!) >= REACH && drawing > low && drawing < high);
            if (turn === MAX_TURNS || !stuck) {
                return { drawings, noteOf: (index, drawing) => known.reduce<number | null>((note, other) => note ?? other(index, drawing), null) };
            }
            middle = path;
        }
    }

    /** Un changement de plan des dessins, tout près du début ou de la fin attendus, est celui de l'animation : on ne le dépasse pas. */
    async #limits(middle: number[], knots: Knot[], open: Open): Promise<Shot> {
        const { b } = this.#scene;
        const [start, stop] = [middle[0]!, middle.at(-1)! + 1];
        const cuts = await this.#cutsAround([start, stop]);
        const [early, late] = [imageAt(b, knots[0]![1] + 1e-3), imageAt(b, knots.at(-1)![1] - 1e-3)];
        return [
            (open[0] ? undefined : cuts.findLast(cut => Math.abs(cut - start) <= REACH && cut <= early)) ?? 0,
            ((open[1] ? undefined : cuts.find(cut => Math.abs(cut - stop) <= REACH && cut > late)) ?? b.images.length) - 1,
        ];
    }

    /** Premier dessin de chaque plan, entre ces deux dessins et un peu autour. */
    async #cutsAround([first, last]: Shot): Promise<number[]> {
        const from = Math.max(0, first - 2 * REACH);
        return cutsOf(await this.#look('b', from, Math.min(this.#scene.b.images.length - 1, last + 2 * REACH)), true).map(cut => cut + from);
    }

    /** Quelques dessins de plus de chaque côté, sans changer de plan. */
    async #around([first, last]: Shot, slack: number): Promise<Shot> {
        const cuts = await this.#cutsAround([first, last]);
        return [Math.max(first - slack, cuts.findLast(cut => cut <= first) ?? 0), Math.min(last + slack, (cuts.find(cut => cut > last) ?? Infinity) - 1)];
    }

    /** Le morceau entier, en passant par les images montrées. */
    async #through([first, last]: Shot, poses: Pose[], open: Open): Promise<Aligned> {
        // Deux points qui se contredisent (un cycle repris au début, par exemple) : chacun a sa part du morceau.
        const groups: Pose[][] = [];
        for (const pose of poses) {
            const before = groups.at(-1)?.at(-1);
            const follows = before && pose.held[1] >= before.held[0] && pose.held[0] - before.held[1] <= MAX_SKIP * (pose.image - before.image);
            if (follows) groups.at(-1)!.push(pose);
            else groups.push([pose]);
        }
        const parts: { from: number; to: number; found: Aligned }[] = [];
        for (const [at, group] of groups.entries()) {
            const next = groups[at + 1]?.[0];
            const [from, to] = [(parts.at(-1)?.to ?? first - 1) + 1, next ? (group.at(-1)!.image + next.image) >> 1 : last];
            parts.push({ from, to, found: await this.#along([from, to], this.#knotsOf(group), [open[0] && !at, open[1] && !next], this.#choicesOf(group, [from, to])) });
        }
        return {
            drawings: parts.flatMap(({ found }) => found.drawings),
            noteOf: (index, drawing) => {
                const { from, found } = parts.find(({ to }) => first + index <= to)!;
                return found.noteOf(first + index - from, drawing);
            },
        };
    }

    /** Une pose commence et finit avec son dessin, s'ils durent à peu près autant ; sinon on ne connaît que le moment montré. */
    #knotsOf(poses: Pose[]): Knot[] {
        const { a, b } = this.#scene;
        return poses.flatMap(({ image, drawing, own, held }, at): Knot[] => {
            const alone = own[0] <= (poses[at - 1]?.own[1] ?? -1) || own[1] >= (poses[at + 1]?.own[0] ?? Infinity);
            if (alone || Math.abs(held[1] - held[0] - own[1] + own[0]) > REACH) return [[middleOf(a, image), middleOf(b, drawing)]];
            return [[a.starts[own[0]]!, b.starts[held[0]]!], [a.starts[own[1] + 1]!, b.starts[held[1] + 1]!]];
        });
    }

    /** Dessins imposés : à toute la pose tenue ou, si ce n'est pas possible, à l'image montrée seule. */
    #choicesOf(poses: Pose[], [from, to]: Shot): Fixed[] {
        const [whole, alone]: [Fixed, Fixed] = [[], []];
        for (const { own, held } of poses) for (let image = Math.max(from, own[0]); image <= Math.min(to, own[1]); image++) whole[image - from] = held;
        for (const { image, held } of poses) whole[image - from] = alone[image - from] = held;
        return [whole, alone];
    }

    /** null si une image montrée est trop loin de l'écart attendu. */
    #straight([first, last]: Shot, { offset, firm, side }: Start, poses: Pose[], noteOf: Aligned['noteOf'], drawnCuts: number[]): Followed['straight'] {
        const { a, b, cuts } = this.#scene;
        const costAt = (image: number, drawing = -1) => (cuts.includes(image) || drawnCuts.includes(drawing) ? CUT_COST : SHIFT_COST);
        // Du plus proche au plus loin : à égalité, l'écart attendu gagne.
        const shifts = Array.from({ length: 2 * REACH + 1 }, (_, at) => (at % 2 ? 1 : -1) * Math.ceil(at / 2) * FRAME);
        const drift = shifts.map(shift => Math.min(MAX_DRIFT, (firm ? FIRM_COST : DRIFT_COST) * Math.abs(shift) / FRAME));
        // Le premier et le dernier dessin vont jusqu'au bord, à une image près.
        const drawingAt = (image: number, shift: number) => {
            const time = middleOf(a, image) + offset + shift;
            return time < -FRAME || time >= b.starts.at(-1)! + FRAME ? -1 : imageAt(b, time);
        };
        const changed = (known: boolean, image: number) => shifts.map(shift => (known && shift ? -costAt(image) : 0));
        let totals = changed(side === 'before', first);
        const back: number[][] = [];
        for (let image = first; image <= last; image++) {
            const best = topOf(totals);
            const shown = poses.find(pose => pose.image === image);
            const from: number[] = [];
            totals = totals.map((total, at) => {
                const drawing = drawingAt(image, shifts[at]!);
                const least = totals[best]! - costAt(image, drawing);
                from.push(total >= least ? at : best);
                if (shown && awayFrom(shown.near, drawing)) return -Infinity;
                const doubt = shown && shown.slack <= CAREFUL ? AWAY_COST * awayFrom(shown.held, drawing) : 0;
                return Math.max(total, least) + ((drawing < 0 ? null : noteOf(image - first, drawing)) ?? UNKNOWN) - drift[at]! - doubt;
            });
            back.push(from);
        }
        const end = changed(side === 'after', last + 1);
        let at = topOf(totals.map((total, index) => total + end[index]!));
        if (totals[at] === -Infinity) return null;
        const path: number[] = [];
        for (let image = last; image >= first; image--) {
            path.unshift(shifts[at]!);
            at = back[image - first]![at]!;
        }
        const drawings = path.map((shift, index) => drawingAt(first + index, shift));
        // Une image montrée avec soin garde son dessin, même si le reste du plan n'est pas tout à fait à cet écart.
        for (const { image: shown, slack, own, held } of poses) {
            if (slack > CAREFUL || !awayFrom(held, drawings[shown - first]!)) continue;
            for (let image = own[0]; image <= own[1]; image++) {
                const drawing = drawings[image - first]!;
                if (awayFrom(held, drawing) <= CAREFUL) drawings[image - first] = Math.min(held[1], Math.max(held[0], drawing));
            }
        }
        return { drawings, ends: [offset + path[0]!, offset + path.at(-1)!] };
    }

    /** Les dessins d'un morceau où ils sont sûrement là, avec cet écart à peu près. */
    async follow(part: Shot, from: Start, points: Shown[], open: Open): Promise<Followed> {
        const { a, b } = this.#scene;
        const start = a.starts[part[0]]!;
        const poses = await Promise.all(points.map(async (point): Promise<Pose> => {
            const held = heldAround(b, point.drawing);
            return { ...point, own: heldAround(a, point.image, part), held, near: await this.#around(held, point.slack) };
        }));
        const { drawings: fine, noteOf } = poses.length ? await this.#through(part, poses, open) : await this.#along(part, [[start, start + from.offset]], open);
        const [low, high] = [part[0], part[1]].map(image => imageAt(b, middleOf(a, image) + from.offset)) as [number, number];
        const cuts = await this.#cutsAround([low, high]);
        const straight = this.#straight(part, from, poses, noteOf, cuts);
        const level = (straight ?? this.#straight(part, from, [], noteOf, cuts)!).drawings;
        let [gain, ahead] = [0, 0];
        fine.forEach((drawing, index) => {
            // Un écart qui ne ressemble pas mieux, du début à la fin, ne prouve rien.
            if (drawing === level[index]) [gain, ahead] = [gain + Math.max(0, ahead), 0];
            else if (drawing >= 0) ahead += (noteOf(index, drawing) ?? 0) - (noteOf(index, level[index]!) ?? 0);
        });
        return { fine, straight, gain: gain + Math.max(0, ahead) };
    }
}
