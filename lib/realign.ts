/**
 * Complète un calage à partir d'une image montrée par le visiteur : « ce dessin va avec cette image », ou « aucun dessin
 * ici ». On cherche le dessin de toutes les autres images du plan en passant forcément par là, puis on regarde si les plans
 * d'à côté avaient la même erreur. Le reste ne bouge pas.
 */
import { piecesOf } from '@/lib/drawings';
import { describe, similarity } from '@/lib/edges';
import { drawingsOf, imageAt, lookAt, middleOf, PART_OF_SHOWN, type Film, type Look, type Run } from '@/lib/exact-poses';
import { bestFraming, frameImage, likelyFramings, ratioOf, type Framing, type Gray } from '@/lib/framing';
import { placeFor, replacePart, type Piece } from '@/lib/pieces';
import { cutsOf, REACH, type Fixed } from '@/lib/poses';

/** Cette image de l'animation va avec ce dessin ; null : elle n'en a pas. */
export interface Mark { image: number; drawing: number | null }
interface Point { image: number; drawing: number }

type Side = 'a' | 'b';
/** Première et dernière image. */
export type Shot = [first: number, last: number];

export interface Scene {
    a: Film;
    b: Film;
    /** Première image de chaque plan de l'animation. */
    cuts: number[];
    run: Run;
}
/** Plan de l'animation où se trouve cette image. */
const shotOf = ({ a, cuts }: Scene, image: number): Shot => [cuts.findLast(cut => cut <= image) ?? 0, (cuts.find(cut => cut > image) ?? a.images.length) - 1];

/** Voisines de l'image montrée, au même écart : une seule paire pourrait tromper sur le cadrage. */
const AROUND = [0, 0, -4, 4, -9, 9];
const MIN_GAIN = 1.05;

/** Cadrage des dessins pour lequel ils tombent sur l'animation, d'après les images montrées. */
async function framingOf({ a, b }: Scene, [first, last]: Shot, points: Point[]): Promise<Framing> {
    const pairs = points.flatMap(({ image, drawing }) => AROUND.map(step => ({ image: image + step, drawing: drawing + step })))
        .filter(({ image, drawing }) => image >= first && image <= last && drawing >= 0 && drawing < b.images.length);
    const ratio = ratioOf(a.images[first]!);
    const whole: Framing = { kind: 'whole', zoom: 1, dx: 0, dy: 0 };
    const own = pairs.map(({ image }) => describe(frameImage(a.images[image]!, whole, ratio)));
    const score = async (framing: Framing) => {
        await new Promise(resolve => setTimeout(resolve));
        return pairs.reduce((sum, { drawing }, at) => sum + similarity(own[at]!, describe(frameImage(b.images[drawing]!, framing, ratio))), 0);
    };
    let best = { framing: whole, value: -Infinity };
    for (const framing of likelyFramings(ratioOf(b.images[points[0]!.drawing]!), ratio)) {
        const value = await score(framing);
        if (value > best.value) best = { framing, value };
    }
    const exact = await bestFraming(score);
    return exact.value > best.value * MIN_GAIN ? exact.framing : best.framing;
}

/** Contours gardés d'un calcul à l'autre : le même plan est relu plusieurs fois. */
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

/** Moments connus des deux vidéos. */
type Knot = [a: number, b: number];
/** Image et dessin montrés, et les images identiques à chacun. */
interface Pose extends Point { own: Shot; held: Shot }
interface Aligned { drawings: number[]; score: number; /** Note de chaque image. */ notes: number[]; /** Images où les dessins changent de plan. */ cuts: number[] }

/** Moment de la deuxième vidéo, à vitesse normale avant et après les moments connus, régulière entre eux. */
function placeOf(knots: Knot[], time: number): number {
    const after = knots.findIndex(([from]) => from > time);
    if (after <= 0) {
        const [from, to] = after ? knots.at(-1)! : knots[0]!;
        return to + time - from;
    }
    const [left, right] = [knots[after - 1]!, knots[after]!];
    return left[1] + (time - left[0]) / (right[0] - left[0]) * (right[1] - left[1]);
}

/** Tout ce qu'il faut pour chercher les dessins d'un plan. */
class Search {
    constructor(private scene: Scene, private framing: Framing, readonly ratio: number, private look: Look) {}

    /** Dessins d'un plan, d'après des moments connus ; « fixed » : ceux que le visiteur a montrés. */
    async along([first, last]: Shot, knots: Knot[], fixed?: Fixed[]): Promise<Aligned> {
        const { a, b, run } = this.scene;
        let middle = Array.from({ length: last - first + 1 }, (_, index) => imageAt(b, placeOf(knots, middleOf(a, first + index))));
        const [low, high] = await this.limits(middle, knots);
        for (let turn = 1; ; turn++) {
            middle = middle.map(drawing => Math.min(high, Math.max(low, drawing)));
            const [min, max] = [Math.max(low, Math.min(...middle) - REACH), Math.min(high, Math.max(...middle) + REACH)];
            const { path, ...found } = await drawingsOf({ first, middle, min, max, zoom: 0 }, a, b, [this.framing], this.ratio, run, { look: this.look, shy: true, ...(fixed && { fixed, floor: FAINT }) });
            const stuck = path.some((drawing, index) => Math.abs(drawing - middle[index]!) >= REACH && drawing > low && drawing < high);
            if (turn === MAX_TURNS || !stuck) return { ...found, cuts: found.cuts.map(cut => cut + first) };
            middle = path;
        }
    }

    /** Un changement de plan des dessins, tout près du début ou de la fin attendus, est celui de l'animation : on ne le dépasse pas. */
    private async limits(middle: number[], knots: Knot[]): Promise<Shot> {
        const { b } = this.scene;
        const [start, stop] = [middle[0]!, middle.at(-1)! + 1];
        const from = Math.max(0, start - 2 * REACH);
        const cuts = cutsOf(await this.look('b', from, Math.min(b.images.length - 1, stop + 2 * REACH)), true).map(cut => cut + from);
        const [early, late] = [imageAt(b, knots[0]![1] + 1e-3), imageAt(b, knots.at(-1)![1] - 1e-3)];
        return [
            cuts.findLast(cut => Math.abs(cut - start) <= REACH && cut <= early) ?? 0,
            (cuts.find(cut => Math.abs(cut - stop) <= REACH && cut > late) ?? b.images.length) - 1,
        ];
    }

    /** Le plan entier, en passant par les images montrées. */
    async through([first, last]: Shot, points: Point[]): Promise<Aligned> {
        const { a, b } = this.scene;
        const poses = points.map(({ image, drawing }) => ({ image, drawing, own: heldAround(a, image, [first, last]), held: heldAround(b, drawing) }));
        // Deux points qui se contredisent (un cycle repris au début, par exemple) : chacun a sa part du plan.
        const groups: (typeof poses)[] = [];
        for (const pose of poses) {
            const before = groups.at(-1)?.at(-1);
            const follows = before && pose.held[1] >= before.held[0] && pose.held[0] - before.held[1] <= MAX_SKIP * (pose.image - before.image);
            if (follows) groups.at(-1)!.push(pose);
            else groups.push([pose]);
        }
        const all: Aligned = { drawings: [], score: 0, notes: [], cuts: [] };
        for (const [at, group] of groups.entries()) {
            const next = groups[at + 1]?.[0];
            const [from, to] = [first + all.drawings.length, next ? (group.at(-1)!.image + next.image) >> 1 : last];
            const part = await this.along([from, to], this.knotsOf(group), this.choicesOf(group, [from, to]));
            all.drawings.push(...part.drawings);
            all.notes.push(...part.notes);
            all.cuts.push(...at ? [from] : [], ...part.cuts);
            all.score += part.score * (to - from + 1) / (last - first + 1);
        }
        return all;
    }

    /** Une pose commence et finit avec son dessin, s'ils durent à peu près autant ; sinon on ne connaît que le moment montré. */
    private knotsOf(poses: Pose[]): Knot[] {
        const { a, b } = this.scene;
        return poses.flatMap(({ image, drawing, own, held }, at): Knot[] => {
            const alone = own[0] <= (poses[at - 1]?.own[1] ?? -1) || own[1] >= (poses[at + 1]?.own[0] ?? Infinity);
            if (alone || Math.abs(held[1] - held[0] - own[1] + own[0]) > REACH) return [[middleOf(a, image), middleOf(b, drawing)]];
            return [[a.starts[own[0]]!, b.starts[held[0]]!], [a.starts[own[1] + 1]!, b.starts[held[1] + 1]!]];
        });
    }

    /** Dessins imposés : à toute la pose tenue ou, si ce n'est pas possible, à l'image montrée seule. */
    private choicesOf(poses: Pose[], [from, to]: Shot): Fixed[] {
        const [whole, alone]: [Fixed, Fixed] = [[], []];
        for (const { own, held } of poses) for (let image = Math.max(from, own[0]); image <= Math.min(to, own[1]); image++) whole[image - from] = held;
        for (const { image, held } of poses) whole[image - from] = alone[image - from] = held;
        return [whole, alone];
    }

    /** Le plan avec les dessins qu'il montrait jusqu'ici, ou tout près s'ils ne se suivent pas ; null s'il n'en montrait presque pas. */
    async before(shot: Shot, drawn: Point[]): Promise<Aligned | null> {
        const { a, b } = this.scene;
        if (drawn.length < (shot[1] - shot[0] + 1) * MIN_DRAWN) return null;
        const exact: Fixed = [];
        for (const { image, drawing } of drawn) exact[image - shot[0]] = [drawing, drawing];
        return this.along(shot, drawn.map(({ image, drawing }): Knot => [middleOf(a, image), middleOf(b, drawing)]), [exact, []]);
    }

    /** Note qu'un plan doit dépasser : bien plus que celle du hasard, qu'il obtient avec les dessins d'un autre. */
    async needed(shot: Shot, [low, high]: Shot): Promise<number> {
        const { a, b } = this.scene;
        const chance = await this.along(shot, [[a.starts[shot[0]]!, b.starts[low]!], [a.starts[shot[1] + 1]!, b.starts[high + 1]!]]);
        return Math.max(PRESENT, chance.score * CLEARLY);
    }

    /** Images sans dessin autour de celle-ci, « first » étant la première du plan : jusqu'à ce que les dessins redeviennent les bons. */
    emptyAround(image: number, [first, last]: Shot, { notes, cuts }: Aligned, points: number[], needed: number): boolean[] {
        const own = heldAround(this.scene.a, image, [first, last]);
        const spans = [first, ...cuts, last + 1];
        const noteOf = (from: number, to: number) => averageOf(notes.slice(from - first, to - first));
        // Un dessin tenu trop longtemps ressemble de moins en moins : la limite est à mi-chemin entre cette image et les bonnes.
        const good = [...notes].sort((x, y) => x - y)[Math.floor((notes.length - 1) * GOOD)]!;
        const limit = Math.max(needed, (noteOf(own[0], own[1] + 1) + good) / 2);
        const empty = Array.from({ length: last - first + 1 }, () => false);
        for (let at = 0; at + 1 < spans.length; at++) {
            const [from, to] = [spans[at]!, spans[at + 1]!];
            const fits = (index: number) => noteOf(Math.max(from, index - SMOOTH), Math.min(to, index + SMOOTH + 1)) >= limit;
            let [start, end] = [from, to];
            if (image >= from && image < to) {
                [start, end] = [own[0], own[1] + 1];
                while (start > from && !fits(start - 1)) start--;
                while (end < to && !fits(end)) end++;
                // Le reste du morceau doit être assez long, et vraiment bon, pour garder ses dessins.
                if (start - from < LASTING || noteOf(from, start) < needed) start = from;
                if (to - end < LASTING || noteOf(end, to) < needed) end = to;
            } else if (noteOf(from, to) >= needed) {
                continue;
            }
            // Une image que le visiteur a montrée avec son dessin le garde, et tout ce qui est au-delà.
            const [before, after] = [points.findLast(point => point <= image), points.find(point => point >= image)];
            for (let index = Math.max(start, (before ?? -1) + 1); index < Math.min(end, after ?? Infinity); index++) empty[index - first] = true;
        }
        return empty;
    }
}
/** Images autour, et durée d'un morceau, pour dire que les dessins sont les bons. */
const SMOOTH = 1;
const LASTING = 8;
/** Note des bonnes images d'un plan : les trois quarts font moins bien. */
const GOOD = 0.75;

/** Dessins montrés par ce calage, image par image. */
const drawnIn = ({ a, b }: Scene, pieces: Piece[], [first, last]: Shot): Point[] => (pieces.length ? Array.from({ length: last - first + 1 }, (_, index) => first + index) : []).flatMap(image => {
    const time = middleOf(a, image);
    const place = placeFor(pieces, time);
    return place.held || time < pieces[0]!.from ? [] : [{ image, drawing: imageAt(b, place.time) }];
});

/** Part des images d'un plan qui ont un dessin, au moins, pour juger son calage d'avant. */
const MIN_DRAWN = 0.3;
/** Un plan voisin doit dépasser la première note, et de cette part celle du hasard et celle de son calage d'avant. */
const PRESENT = 0.3;
const CLEARLY = 1.35;
const BETTER = 1.1;
/** Plans sautés de suite : les dessins n'ont pas toujours tous ceux de l'animation. */
const MAX_MISSING = 2;

export interface Realigned { pieces: Piece[]; /** Plans remis en place. */ shots: Shot[] }

const averageOf = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length);

/** Premier et dernier dessin d'un plan, avec leur image. */
const edgesOf = ([first]: Shot, drawings: number[]) => {
    const drawn = drawings.flatMap((drawing, index) => (drawing < 0 ? [] : [{ image: first + index, drawing }]));
    return drawn.length ? { start: drawn[0]!, end: drawn.at(-1)!, range: [Math.min(...drawn.map(({ drawing }) => drawing)), Math.max(...drawn.map(({ drawing }) => drawing))] as Shot } : null;
};

/**
 * Calage corrigé par la dernière de ces images montrées par le visiteur (« marks », dans l'ordre où il les a montrées). Un plan
 * qu'il a déjà touché ne bouge plus tout seul. « onResult » donne le résultat dès que le plan est prêt, puis après chaque autre plan.
 */
export async function realign(scene: Scene, base: Piece[] | null, marks: Mark[], onResult: (result: Realigned) => void): Promise<void> {
    const { a, b } = scene;
    const mark = marks.at(-1)!;
    const shot = shotOf(scene, mark.image);
    const within = ([first, last]: Shot, { image }: Mark) => image >= first && image <= last;
    // Il a pu changer d'avis sur une image : seul son dernier choix compte.
    const inside = marks.filter((item, at) => within(shot, item) && !marks.slice(at + 1).some(({ image }) => image === item.image)).sort((x, y) => x.image - y.image);
    const points = inside.filter((item): item is Point => item.drawing !== null);

    let pieces = base ?? [];
    const drawn = drawnIn(scene, pieces, shot);
    // Aucun dessin montré, et aucun ici : il n'y a rien à calculer.
    if (!points.length && !drawn.length) return;
    const framing = await framingOf(scene, shot, points.length ? points : drawn.filter((_, at) => at % Math.ceil(drawn.length / SAMPLED) === 0));
    const ratio = ratioOf(a.images[shot[0]]!);
    const search = new Search(scene, framing, ratio, remember(scene, framing, ratio));

    const shots: Shot[] = [];
    const known = (other: Shot) => marks.some(item => within(other, item)) || shots.some(([first]) => first === other[0]);
    const put = (part: Shot, drawings: number[]) => {
        pieces = replacePart(pieces, { from: a.starts[part[0]]!, to: a.starts[part[1] + 1]! }, piecesOf([...Array.from({ length: part[0] }, () => -1), ...drawings], a.starts, b.starts));
        shots.push(part);
        onResult({ pieces, shots: [...shots] });
    };

    const found = points.length ? await search.through(shot, points) : await search.before(shot, drawn);
    // Sans image montrée, les dessins qui restent sont ceux d'avant.
    const drawings = found && points.length ? found.drawings : Array.from({ length: shot[1] - shot[0] + 1 }, (_, index) => drawn.find(({ image }) => image === shot[0] + index)?.drawing ?? -1);
    const nones = inside.filter(({ drawing }) => drawing === null);
    if (nones.length) {
        const limit = !found ? Infinity : points.length ? Math.max(PRESENT, found.score * PART_OF_SHOWN) : await search.needed(shot, elsewhere(b, edgesOf(shot, drawings)!.range));
        for (const { image } of nones) {
            const empty = found ? search.emptyAround(image, shot, found, points.map(point => point.image), limit) : drawings.map(() => true);
            empty.forEach((none, index) => { if (none) drawings[index] = -1; });
        }
    }
    put(shot, drawings);
    const own = edgesOf(shot, drawings);
    if (!own || !points.length) return;
    // Des dessins qui ne ressemblent pas à ce plan ne disent rien sur les autres.
    if (found!.score < await search.needed(shot, elsewhere(b, own.range))) return;

    // Les plans voisins, tant que la suite des dessins leur va nettement mieux que ce qu'ils montraient.
    for (const direction of [1, -1] as const) {
        let drawing = direction > 0 ? own.end.drawing + 1 : own.start.drawing - 1;
        let next = direction > 0 ? shot[1] + 1 : shot[0] - 1;
        for (let missing = 0; missing <= MAX_MISSING && next >= 0 && next < a.images.length && drawing >= 0 && drawing < b.images.length;) {
            const near = shotOf(scene, next);
            if (known(near)) break;
            const needed = Math.max(await search.needed(near, own.range), found!.score * PART_OF_SHOWN);
            const before = base ? (await search.before(near, drawnIn(scene, base, near)))?.score ?? 0 : 0;
            const after = await search.along(near, direction > 0 ? [[a.starts[near[0]]!, b.starts[drawing]!]] : [[a.starts[near[1] + 1]!, b.starts[drawing + 1]!]]);
            const edges = edgesOf(near, after.drawings);
            next = direction > 0 ? near[1] + 1 : near[0] - 1;
            if (edges && after.score >= needed && after.score >= before * BETTER) {
                put(near, after.drawings);
                drawing = direction > 0 ? edges.end.drawing + 1 : edges.start.drawing - 1;
                missing = 0;
            } else if (before >= needed) {
                // Déjà juste : la suite l'est sans doute aussi.
                break;
            } else {
                missing++;
            }
        }
    }

    // Un plan qui montrait les dessins du plan corrigé, en leur ressemblant moins que lui, n'a plus rien à montrer là.
    const [low, high] = own.range;
    const using = drawnIn(scene, pieces, [0, a.images.length - 1]).filter(({ drawing }) => drawing > low && drawing < high);
    for (let at = 0; at < using.length;) {
        const other = shotOf(scene, using[at]!.image);
        const shared = using.filter(item => within(other, item));
        at += shared.length || 1;
        if (known(other)) continue;
        const before = await search.before(other, drawnIn(scene, pieces, other));
        const shown = shared.map(({ drawing }) => drawing);
        const here = shared.map(({ image }) => before?.notes[image - other[0]] ?? 0);
        const there = drawings.flatMap((drawing, index) => (drawing >= Math.min(...shown) && drawing <= Math.max(...shown) ? [found!.notes[index]!] : []));
        if (before && (averageOf(here) >= averageOf(there) || before.score >= await search.needed(other, elsewhere(b, edgesOf(other, before.drawings)?.range ?? own.range)))) continue;
        for (const { image } of shared) pieces = replacePart(pieces, { from: a.starts[image]!, to: a.starts[image + 1]! }, []);
        onResult({ pieces, shots: [...shots] });
    }
}

/** Images d'un plan regardées pour retrouver le cadrage de ses dessins. */
const SAMPLED = 3;
/** Autant de dessins, juste après ceux-ci ou juste avant : ceux d'un autre plan. */
function elsewhere(b: Film, [low, high]: Shot): Shot {
    const [length, end] = [high - low + 1, b.images.length - 1];
    if (high + length <= end) return [high + 1, high + length];
    return low >= length ? [low - length, low - 1] : [0, end];
}
