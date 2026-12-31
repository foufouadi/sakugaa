/**
 * Complète un calage à partir d'une image montrée par le visiteur : « ce dessin va avec cette image », ou « aucun dessin
 * ici ». On suit tout le clip en passant par là : le passage de cette image est recalé, puis ce qui avait la même erreur.
 * Le reste ne bouge pas.
 */
import { piecesOf } from '@/lib/drawings';
import { FRAME } from '@/lib/frame-rate';
import { imageAt, middleOf, type Film } from '@/lib/exact-poses';
import { ratioOf, type Framing } from '@/lib/framing';
import { awayFrom, CAREFUL, framingOf, heldAround, PartSearch, placeOf, type Followed, type Knot, type Point, type Scene, type Shot, type Shown, type Start } from '@/lib/part-search';
import { placeFor, replacePart, type Piece } from '@/lib/pieces';
import { REACH, wholeFraming } from '@/lib/poses';
import { commonShot, drawingIn, followEdit, LOST, sameEdit, type SameEdit } from '@/lib/same-edit';
import { EXPECTED, JUMP_COST, routeThrough, sampleOf, samplesOf, STEP, type Route } from '@/lib/route';

/** Cette image de l'animation va avec ce dessin ; null : elle n'en a pas. « sure » : il a déjà vu un résultat pour elle, et il y revient. « only » : elle seule n'a pas de dessin, le reste de son plan ne bouge pas. */
export interface Mark { image: number; drawing: number | null; sure?: boolean; only?: boolean }

/** Plan de l'animation où se trouve cette image. */
export const shotOf = ({ a, cuts }: Pick<Scene, 'a' | 'cuts'>, image: number): Shot => [cuts.findLast(cut => cut <= image) ?? 0, (cuts.find(cut => cut > image) ?? a.images.length) - 1];
const within = ([first, last]: Shot, image: number) => image >= first && image <= last;

/** Dessin de chaque image avec ce calage ; -1 : il n'y en a pas. */
const drawnBy = ({ a, b }: Scene, pieces: Piece[]): number[] => a.images.map((_, image) => {
    const time = middleOf(a, image);
    if (!pieces.length || time < pieces[0]!.from) return -1;
    const place = placeFor(pieces, time);
    return place.held ? -1 : imageAt(b, place.time);
});

/** Passage de l'animation que les dessins suivent sans sauter. */
interface Line {
    first: number;
    last: number;
    /** Images où ils sont sûrement là, sans les bords ajoutés pour aller jusqu'au changement de plan. */
    sure: Shot;
    /** Avance des dessins, en secondes. */
    offset: number;
}
/** Un passage s'arrête souvent à quelques images du vrai changement de plan, avant ou après. */
const TRIM = 4;
const EXTEND = 16;

/** Passages de tout le clip, en passant par les images montrées. */
async function linesThrough({ a, b, cuts, run }: Scene, marks: Mark[], framings: Framing[], sure: number): Promise<{ lines: Line[]; route: Route }> {
    const ratio = ratioOf(a.images[0]!);
    const { features } = await run.search({ images: samplesOf(a), framing: wholeFraming, ratio });
    const known = new Map(marks.map(({ image, drawing }) => [sampleOf(a, image), drawing === null ? -1 : sampleOf(b, drawing)]));
    const tables = await Promise.all(framings.map(async framing => (await run.search({ images: samplesOf(b), framing, ratio, against: features })).found!.table));
    const route = routeThrough(tables, known, features.length, sure);

    const lines: Line[] = [];
    a.images.forEach((_, image) => {
        const sample = sampleOf(a, image);
        const drawing = route.path[sample] ?? -1;
        if (drawing < 0) return;
        const [before, offset] = [lines.at(-1), (drawing - sample) * STEP];
        if (before && before.last === image - 1 && Math.abs(before.offset - offset) < STEP / 2) before.last = before.sure[1] = image;
        else lines.push({ first: image, last: image, sure: [image, image], offset });
    });
    const ends = [...cuts, a.images.length];
    /** Bord d'un passage : le début ou la fin des dessins s'ils sont tout près, sinon le changement de plan. « at » : première image après le bord. */
    const edgeOf = (at: number, outward: 1 | -1, limit: number) => {
        const next = outward > 0 ? ends.find(cut => cut >= at) : ends.findLast(cut => cut <= at);
        const cut = ends.find(end => Math.abs(end - at) <= TRIM) ?? (next !== undefined && Math.abs(next - at) <= EXTEND ? next : at);
        const edge = Math.abs(limit - at) <= EXTEND || (limit - cut) * outward < 0 ? limit : cut;
        // Jamais par-dessus une image que le visiteur a montrée.
        const [from, to] = [Math.min(edge, at), Math.max(edge, at) - 1];
        return marks.some(({ image, drawing }) => within([from, to], image) && (drawing === null) === (edge - at) * outward > 0) ? at : edge;
    };
    lines.forEach((line, index) => {
        const [before, after] = [lines[index - 1], lines[index + 1]];
        const shows = (image: number) => middleOf(a, image) + line.offset;
        const lowest = a.images.findIndex((_, image) => shows(image) >= 0);
        const highest = a.images.findLastIndex((_, image) => shows(image) < b.starts.at(-1)!) + 1;
        line.first = Math.max(edgeOf(line.first, -1, lowest), before ? before.last + 1 : 0);
        line.last = Math.min(edgeOf(line.last + 1, 1, highest), after?.first ?? Infinity) - 1;
    });
    return { lines: lines.filter(({ first, last }) => last >= first), route };
}

/** Longueur des morceaux cherchés à la fois : assez pour bien juger, assez peu pour répondre vite. */
const MIN_PART = 48;
const MAX_PART = 160;

/** Un passage coupé en morceaux, entre deux changements de plan si possible. */
export function partsOf({ cuts }: Pick<Scene, 'cuts'>, { first, last }: Pick<Line, 'first' | 'last'>, keeps: (image: number) => boolean): Shot[] {
    const parts: Shot[] = [];
    let start = first;
    for (let end = first; end <= last; end++) {
        if (!keeps(end)) { start = end + 1; continue; }
        const length = end - start + 1;
        const done = length >= MAX_PART || (length >= MIN_PART && cuts.includes(end + 1) && last - end >= MIN_PART);
        if (end < last && keeps(end + 1) && !done) continue;
        parts.push([start, end]);
        start = end + 1;
    }
    return parts;
}

/** Écart d'une image à la suivante, et trou, en images, au-delà desquels ce n'est plus le même passage. */
const SLIP = 3;
export const HOLE = 12;

/** Le passage de cette image, avec ceux qui le suivent ou le précèdent à presque le même écart. */
function passageAt(lines: Line[], image: number): Line | null {
    const at = lines.findIndex(({ first, last }) => within([first, last], image));
    if (at < 0) return null;
    const { offset } = lines[at]!;
    const follows = (next: number) => {
        const [before, after] = [lines[next - 1], lines[next]];
        return before && after && after.first - before.last <= HOLE && [before, after].every(line => Math.abs(line.offset - offset) <= REACH * FRAME);
    };
    let [from, to] = [at, at];
    while (follows(from)) from--;
    while (follows(to + 1)) to++;
    const [start, end] = [lines[from]!, lines[to]!];
    return { first: start.first, last: end.last, sure: [start.sure[0], end.sure[1]], offset };
}

/** Numéro du passage de chaque image : les dessins y avancent sans sauter, ou bien il n'y en a pas. */
export function passagesOf({ a, b }: Pick<Scene, 'a' | 'b'>, drawings: number[]): number[] {
    const passages: number[] = [];
    let [count, drawn] = [0, -1];
    const offsetOf = (image: number) => middleOf(b, drawings[image]!) - middleOf(a, image);
    drawings.forEach((drawing, image) => {
        if (drawing < 0) {
            passages[image] = image && drawings[image - 1]! < 0 ? passages[image - 1]! : count++;
            return;
        }
        const follows = drawn >= 0 && image - drawn <= HOLE && Math.abs(offsetOf(image) - offsetOf(drawn)) <= SLIP * FRAME;
        // Un trou très court fait partie du passage.
        if (follows) passages.fill(passages[drawn]!, drawn + 1);
        passages[image] = follows ? passages[drawn]! : count++;
        drawn = image;
    });
    return passages;
}

/** Morceaux déjà cherchés pour ces vidéos : d'un choix à l'autre, presque rien ne change. */
const followed = new WeakMap<Film, Map<string, Followed>>();

/** Gain du chemin fin sur le chemin droit, par image : au-dessous c'est du bruit, au-dessus le rythme des dessins change vraiment. */
const LIVELY = 0.25;
const MIN_JUDGED = 24;
/** Pareil quand deux images d'un même plan sont montrées à des écarts différents : moins fort, c'est qu'il s'est trompé sur l'une d'elles. */
const UNEVEN = 0.1;
/** Un seul rythme pour tout le passage, jugé sur ce qu'on en connaît. */
const isLively = (parts: Followed[], least = LIVELY) => parts.reduce((sum, { gain }) => sum + gain, 0) >= least * Math.max(MIN_JUDGED, parts.reduce((sum, { fine }) => sum + fine.length, 0));

/** Dessins d'un morceau, au rythme de l'animation et à leur propre rythme ; « sure » : images de son passage où ils sont sûrement là. */
async function followIn(scene: Scene, part: Shot, sure: Shot, from: Start, points: Shown[]): Promise<Followed> {
    const { a, b } = scene;
    const { offset } = from;
    const inside = points.filter(({ image }) => within(part, image));
    const known = followed.get(a) ?? new Map<string, Followed>();
    followed.set(a, known);
    const key = JSON.stringify([part, sure, inside, { ...from, offset: Math.round(offset / FRAME * 4) }]);
    const again = known.get(key);
    if (again) return again;
    const some = [0.2, 0.5, 0.8].map(at => part[0] + Math.floor(at * (part[1] - part[0] + 1))).map(image => ({ image, drawing: imageAt(b, middleOf(a, image) + offset) }));
    const framing = await framingOf(scene, part, [...inside, ...some]);
    const { fine, ...found } = await new PartSearch(scene, framing).follow(part, from, inside, [sure[0] < part[0], sure[1] > part[1]]);
    // Des images trop sombres ou trop vides pour être sûr, au milieu d'un passage : les dessins y continuent.
    const filled = fine.map((drawing, index) => {
        if (drawing >= 0 || !within(sure, part[0] + index)) return drawing;
        const sides = [fine.findLastIndex((other, at) => at < index && other >= 0), fine.findIndex((other, at) => at > index && other >= 0)].filter(at => at >= 0);
        const knots = sides.map((at): Knot => [middleOf(a, part[0] + at), middleOf(b, fine[at]!)]);
        return imageAt(b, placeOf(knots.length ? knots : [[0, offset]], middleOf(a, part[0] + index)));
    });
    known.set(key, { ...found, fine: filled });
    return { ...found, fine: filled };
}
const drawingsOf = ({ fine, straight }: Followed, free: boolean) => (straight && !free ? straight.drawings : fine);

/** Dessins d'écart avec le bon quand un visiteur se trompe : mesuré sur de vrais clips, la ressemblance y remédie presque toujours. */
const SLACK = 4;

/**
 * Dessins montrés, et de combien il a pu se tromper. Une petite correction, ou une deuxième image du même plan, est montrée avec
 * soin ; sinon, le bon dessin est au moins plus près de celui qu'il montre que de celui qu'il refuse.
 */
function shownBy(scene: Scene, marks: Mark[], before: number[], { image: shown, sure }: Mark): Shown[] {
    const points = marks.filter((mark): mark is Point => mark.drawing !== null).sort((x, y) => x.image - y.image);
    const insists = sure || points.some(({ image }) => image !== shown && within(shotOf(scene, shown), image));
    const last = points.find(({ image }) => image === shown);
    return points.map(point => {
        const { image, drawing } = point;
        // Des deux, la dernière montrée est la plus sûre.
        if (last && disagree(scene, last, point)) return { ...point, slack: Infinity };
        const gap = before[image]! < 0 ? Infinity : awayFrom(heldAround(scene.b, drawing), before[image]!);
        const slack = image !== shown ? (gap > CAREFUL ? SLACK : CAREFUL) : insists ? CAREFUL : Math.ceil(gap / 2) - 1;
        return { ...point, slack: Math.min(SLACK, Math.max(CAREFUL, slack)) };
    });
}

/** Écarts entre lesquels cette image montre bien ce dessin. */
function spanOf({ a, b }: Scene, { image, drawing }: Point): Shot {
    const held = heldAround(b, drawing);
    return [b.starts[held[0]]! - middleOf(a, image), b.starts[held[1] + 1]! - middleOf(a, image)];
}
/** Deux images d'un même plan, montrées à des écarts différents : l'une est fausse, ou bien les dessins ont leur propre rythme. */
function disagree(scene: Scene, one: Point, other: Point): boolean {
    if (!within(shotOf(scene, one.image), other.image)) return false;
    const [x, y] = [spanOf(scene, one), spanOf(scene, other)];
    return Math.max(x[0], y[0]) - Math.min(x[1], y[1]) > FRAME;
}

/** Images montrées qu'il faut dans un même plan pour en connaître le rythme, et écart à partir duquel il n'est plus celui de l'animation. */
const MIN_STEADY = 3;
const OWN_PACE = 0.25;
const MAX_PACE = 4;
/** Part d'un plan qui a déjà ses dessins, à partir de laquelle on les garde. */
const MOSTLY = 0.8;
/**
 * Des dessins filmés plus lentement ou plus vite que l'animation, à un rythme régulier : au moins trois images montrées dans ce plan
 * sont sur la même ligne. Tout le plan la suit alors, en passant par chacune ; null si le rythme est celui de l'animation, ou change.
 */
function steadyIn({ b }: Pick<Scene, 'b'>, shot: Shot, points: Point[]): { first: number; drawings: number[] } | null {
    const own = points.filter(({ image }) => within(shot, image)).sort((x, y) => x.image - y.image);
    const [start, end] = [own[0], own.at(-1)];
    if (own.length < MIN_STEADY || !start || !end) return null;
    const pace = (end.drawing - start.drawing) / (end.image - start.image);
    if (pace <= 0 || pace > MAX_PACE || Math.abs(pace - 1) < OWN_PACE) return null;
    if (own.some(({ image, drawing }) => Math.abs(start.drawing + (image - start.image) * pace - drawing) > SLACK * Math.max(1, pace))) return null;
    const lineAt = (image: number) => {
        const after = own.findIndex(point => point.image >= image);
        const [from, to] = [own[after - 1], own[after]];
        // Au-delà des images montrées, au même rythme.
        if (!from || !to) {
            const near = to ?? end;
            return Math.round(near.drawing + (image - near.image) * pace);
        }
        return Math.round(from.drawing + (image - from.image) * (to.drawing - from.drawing) / (to.image - from.image));
    };
    const images = Array.from({ length: shot[1] - shot[0] + 1 }, (_, at) => shot[0] + at).filter(image => within([0, b.images.length - 1], lineAt(image)));
    return { first: images[0]!, drawings: images.map(lineAt) };
}

/**
 * Dessins de ce plan quand il est déjà presque bon (« before ») ; null s'il faut le chercher. Le dessin montré était déjà là : rien
 * ne bouge. Des dessins à leur propre rythme, qui passent tout près des images montrées, le gardent : seul le petit écart est
 * rattrapé, car une recherche au rythme de l'animation les décalerait.
 */
function keptIn({ b }: Pick<Scene, 'b'>, [first, last]: Shot, points: Point[], shown: number, before: number[]): number[] | null {
    const old = before.slice(first, last + 1);
    const own = points.filter(({ image }) => within([first, last], image)).sort((x, y) => x.image - y.image);
    const gapAt = ({ image, drawing }: Point) => drawing - before[image]!;
    if (!own.length || own.some(point => before[point.image]! < 0 || Math.abs(gapAt(point)) > HOLE)) return null;
    const isRight = own.some(point => point.image === shown && gapAt(point) === 0);
    // À partir de trois images montrées, un plan plein de trous se cale mieux sur leur ligne.
    const isFull = old.filter(other => other >= 0).length >= old.length * MOSTLY;
    if (isRight && (isFull || own.length < MIN_STEADY)) return old;
    const [from, to] = [old.findIndex(other => other >= 0), old.findLastIndex(other => other >= 0)];
    if (!isFull || to - from < MIN_JUDGED || Math.abs((old[to]! - old[from]!) / (to - from) - 1) < OWN_PACE) return null;
    let highest = 0;
    return old.map((other, at) => {
        if (other < 0) return -1;
        const image = first + at;
        const after = own.findIndex(point => point.image >= image);
        const [left, right] = [own[after - 1], own[after]];
        const gap = left && right ? gapAt(left) + (image - left.image) * (gapAt(right) - gapAt(left)) / (right.image - left.image) : gapAt(right ?? own.at(-1)!);
        // Jamais en arrière, ni hors des dessins.
        highest = Math.min(b.images.length - 1, Math.max(highest, Math.round(other + gap)));
        return highest;
    });
}

/** Plan sans dessins, jusqu'aux images où le visiteur en a montré un. */
function emptyAround([first, last]: Shot, { image }: Mark, points: Point[]): Shot {
    const [before, after] = [points.some(point => within([first, image], point.image)), points.some(point => within([image, last], point.image))];
    return [before ? image : first, after ? image : last];
}

/** Cadrages différents essayés pour tout le clip : chacun prend du temps. */
const MAX_FRAMINGS = 3;
const sameFraming = (one: Framing, other: Framing) => one.kind === other.kind && Math.abs(one.zoom - other.zoom) < 0.05 && Math.abs(one.dx - other.dx) < 0.05 && Math.abs(one.dy - other.dy) < 0.05;

/**
 * Autour de l'image montrée, là où la recherche n'a rien reconnu : dans un même plan, la suite des dessins est la suite de
 * l'animation. Ils continuent donc au même rythme, jusqu'à un changement de plan de l'un ou de l'autre, un passage déjà
 * trouvé, ou une image que le visiteur a dite sans dessin. « now » est complété sur place ; renvoie les images changées.
 */
export function carryOn(scene: Pick<Scene, 'a' | 'b' | 'cuts' | 'drawnCuts'>, now: number[], shown: Point, points: Point[], isBare: (image: number) => boolean): Shot | null {
    const { a, b, drawnCuts } = scene;
    const shot = shotOf(scene, shown.image);
    const sceneAt = (drawing: number) => drawnCuts.findLastIndex(cut => cut <= drawing);
    const offsetOf = ({ image, drawing }: Point) => middleOf(b, drawing) - middleOf(a, image);
    const own = points.filter(point => within(shot, point.image) && sceneAt(point.drawing) === sceneAt(shown.drawing)).sort((x, y) => x.image - y.image);
    // Des dessins à leur propre rythme : au-delà des images montrées, on ne sait pas comment ils avancent.
    const uneven = own.some(point => Math.abs(offsetOf(point) - offsetOf(shown)) > SLACK * FRAME);
    if (own.some((point, at) => at && point.drawing < own[at - 1]!.drawing)) return null;
    const knots = own.map(({ image, drawing }): Knot => [middleOf(a, image), middleOf(b, drawing)]);
    const area: Shot = uneven ? [own[0]!.image, own.at(-1)!.image] : shot;
    const edges = ([1, -1] as const).map(toward => {
        let [edge, anchor, ended] = [shown.image, shown, false];
        /** Dessins mal placés, à rebours de celui qu'il a montré : leur suite l'est aussi. */
        let wrong = -1;
        for (let image = shown.image + toward; within(area, image) && !isBare(image); image += toward) {
            const time = placeOf(knots, middleOf(a, image));
            const target = time < 0 || time >= b.starts.at(-1)! ? -1 : imageAt(b, time);
            ended ||= target < 0 || sceneAt(target) !== sceneAt(shown.drawing);
            const old = now[image]!;
            const isOwn = points.some(point => point.image === image);
            const backward = old >= 0 && !isOwn && sceneAt(old) === sceneAt(shown.drawing)
                && ((old - shown.drawing) * toward <= 0 ? Math.abs(old - target) > SLACK : wrong >= 0 && Math.abs(old - wrong) <= SLACK);
            wrong = backward ? old : -1;
            if (ended && !backward) break;
            if (old >= 0 && !backward) {
                // Il rejoint des dessins déjà trouvés : ceux d'entre deux avancent de l'un à l'autre.
                if (sceneAt(old) === sceneAt(shown.drawing) && old !== target) {
                    for (let at = anchor.image + toward; at !== image; at += toward) now[at] = Math.round(anchor.drawing + (old - anchor.drawing) * (at - anchor.image) / (image - anchor.image));
                }
                if (Math.abs(old - target) > SLACK) break;
                anchor = { image, drawing: old };
                continue;
            }
            now[image] = ended ? -1 : target;
            edge = image;
        }
        return edge;
    });
    return edges.some(edge => edge !== shown.image) ? [edges[1]!, edges[0]!] : null;
}

/** Écart, en images, au-dessous duquel un calage est déjà le bon. */
const CLOSE = 2;
/** Un dessin ne sert pas à deux endroits : moins d'images que ça en double, c'est seulement un bord qui a glissé. */
const TWICE = 6;
/** Sauf si l'animation se répète : l'autre endroit lui ressemble alors presque autant. */
const AS_GOOD = 0.7;
/** Images d'un calage regardées pour retrouver le cadrage de ses dessins. */
const SAMPLED = 3;

/** Montage commun des deux vidéos, cherché une fois. */
const edits = new WeakMap<Film, SameEdit | null>();
function editOf(scene: Scene): SameEdit | null {
    const known = edits.get(scene.a);
    if (known !== undefined) return known;
    const edit = sameEdit(scene);
    edits.set(scene.a, edit);
    return edit;
}

type OnStep = (share: number, change?: { pieces: Piece[]; more: boolean }) => void;

/**
 * Calage corrigé par la dernière de ces images montrées par le visiteur (« marks », dans l'ordre où il les a montrées). Quand les
 * dessins ont le montage de l'animation, son choix ne vaut que pour son plan, et les autres suivent ce montage. « onStep » donne la
 * part déjà calculée et, dès qu'un passage change, le nouveau calage ; « more » : d'autres plans que le sien ont bougé.
 */
export async function realign(scene: Scene, base: Piece[] | null, marks: Mark[], onStep: OnStep): Promise<void> {
    const { a, b } = scene;
    const last = marks.at(-1)!;
    const edit = last.only ? null : editOf(scene);
    const own = edit && commonShot(edit, last.image);
    const chosen = marks.filter(({ image }, at) => !marks.slice(at + 1).some(other => other.image === image));
    const driftOf = ({ image, drawing }: Mark) => (edit && drawing !== null ? drawing - drawingIn(edit, scene, image) : 0);
    // Hors de ce montage, ou s'il montre autre chose, il a raison contre lui.
    if (!edit || !own || Math.abs(driftOf(last)) > LOST) return realignAlone(scene, base, marks, onStep);

    const before = drawnBy(scene, base ?? []);
    const inOwn = chosen.filter(({ image }) => within(own, image));
    /** Un plan où il a déjà montré quelque chose ne bouge plus tout seul. */
    const isTouched = (shot: Shot) => chosen.some(({ image }) => within(shot, image));
    // Il a montré ce montage dans deux plans, et rien d'autre nulle part : les petits écarts de la recherche étaient des erreurs.
    const shown = chosen.filter(({ drawing }) => drawing !== null);
    const isSure = shown.every(mark => Math.abs(driftOf(mark)) <= CAREFUL) && edit.shots.filter(shot => shown.some(({ image }) => within(shot, image))).length > 1;
    const settle = (drawings: number[]) => {
        const others = followEdit(edit, scene, before, isTouched, isSure);
        const now = a.images.map((_, image) => (within(own, image) ? drawings[image]! : others[image]!));
        for (let image = own[0]; image <= own[1]; image++) {
            // Un dessin d'un autre plan n'a rien à faire dans celui-ci.
            if (now[image]! >= 0 && Math.abs(now[image]! - drawingIn(edit, scene, image)) > 2 * LOST) now[image] = drawingIn(edit, scene, image);
        }
        return { pieces: piecesOf(now, a.starts, b.starts), more: others.some((drawing, image) => !within(own, image) && drawing !== before[image]) };
    };
    // Il confirme ce montage : tout son plan le suit. Un seul autre choix différent, plus ancien, ne compte plus.
    if (last.drawing !== null && Math.abs(driftOf(last)) <= CAREFUL && before[last.image] !== last.drawing && inOwn.filter(mark => mark.drawing !== null && Math.abs(driftOf(mark)) > CAREFUL).length < 2) {
        const bare = new Set(inOwn.filter(({ drawing }) => drawing === null).flatMap(({ image, only }) => {
            const [from, to] = only ? heldAround(a, image, shotOf(scene, image)) : [image, image];
            return Array.from({ length: to - from + 1 }, (_, at) => from + at);
        }));
        const drift = driftOf(last);
        const straight = before.map((_, image) => (!within(own, image) ? -1 : bare.has(image) ? -1 : Math.min(b.images.length - 1, Math.max(0, drawingIn(edit, scene, image) + drift))));
        return onStep(1, settle(straight));
    }
    let moved = false;
    await realignAlone(scene, base, marks, (share, change) => {
        moved ||= Boolean(change);
        onStep(share, change && settle(drawnBy(scene, change.pieces)));
    });
    if (!moved) onStep(1, settle(before));
}

/** Pareil, en ne regardant que les images. Un plan qu'il a déjà touché, ailleurs, ne bouge plus tout seul. */
async function realignAlone(scene: Scene, base: Piece[] | null, marks: Mark[], onStep: OnStep): Promise<void> {
    const { a, b } = scene;
    const { image: shown, drawing } = marks.at(-1)!;
    const shot = shotOf(scene, shown);
    // Il a pu changer d'avis sur une image : seul son dernier choix compte.
    const chosen = marks.filter(({ image }, at) => !marks.slice(at + 1).some(other => other.image === image));

    // Un calage peut continuer au-delà de la fin : ce bout resterait seul, et fausserait le passage à comparer.
    let pieces = replacePart(base ?? [], { from: a.starts.at(-1)!, to: Infinity }, []);
    const before = drawnBy(scene, pieces);
    /** Images laissées sans dessin avec celle-ci : les mêmes, tant que l'animation ne bouge pas. */
    const bareWith = ({ image, only }: Mark): number[] => {
        const [first, last] = only ? heldAround(a, image, shotOf(scene, image)) : [image, image];
        return Array.from({ length: last - first + 1 }, (_, at) => first + at);
    };
    if (marks.at(-1)!.only) {
        const held = bareWith(marks.at(-1)!);
        pieces = replacePart(pieces, { from: a.starts[held[0]!]!, to: a.starts[held.at(-1)! + 1]! }, []);
        return onStep(1, { pieces, more: false });
    }
    const points = shownBy(scene, chosen, before, marks.at(-1)!);
    const all = a.images.map((_, image) => image);
    const drawn = all.filter(image => before[image]! >= 0).map(image => ({ image, drawing: before[image]! }));
    // Aucun dessin montré, et aucun ailleurs : il n'y a rien à calculer.
    if (!points.length && !drawn.length) return;
    const kept = drawing === null ? null : keptIn(scene, shot, points, shown, before);
    const bare = chosen.filter(mark => mark.drawing === null).flatMap(bareWith);
    if (kept) {
        const whole = [...before];
        whole.splice(shot[0], kept.length, ...kept);
        carryOn(scene, whole, { image: shown, drawing: drawing! }, points, image => bare.includes(image));
        const own = whole.slice(shot[0], shot[1] + 1);
        if (own.some((other, at) => other !== before[shot[0] + at]))
            pieces = replacePart(pieces, { from: a.starts[shot[0]]!, to: a.starts[shot[1] + 1]! }, piecesOf([...Array.from({ length: shot[0] }, () => -1), ...own], a.starts, b.starts));
        return onStep(1, { pieces, more: false });
    }
    const guides = points.length ? points.filter(({ image }) => image === shown) : drawn.filter(({ image }) => !within(shot, image));
    const guide = guides.length ? guides : points.length ? points : drawn;
    const framing = await framingOf(scene, [0, a.images.length - 1], guide.filter((_, at) => at % Math.ceil(guide.length / SAMPLED) === 0));

    // Les autres scènes montrées ont parfois un autre cadrage : une feuille en quatre cases, puis une image entière.
    const sceneAt = (other: number) => scene.drawnCuts.findLastIndex(cut => cut <= other);
    const otherScenes = new Map(points.filter(point => drawing === null || sceneAt(point.drawing) !== sceneAt(drawing)).map(point => [sceneAt(point.drawing), point]));
    const framings = [framing];
    for (const point of otherScenes.values()) {
        const found = await framingOf(scene, shotOf(scene, point.image), [point]);
        if (framings.length < MAX_FRAMINGS && !framings.some(known => sameFraming(known, found))) framings.push(found);
    }

    const { lines, route } = await linesThrough(scene, chosen, [...framings, wholeFraming], framings.length);
    let more = false;
    let [step, steps] = [1, 1];
    const now = [...before];
    const put = ([first, last]: Shot, drawings: number[]) => {
        if (drawings.every((other, index) => other === now[first + index])) return;
        now.splice(first, drawings.length, ...drawings);
        pieces = replacePart(pieces, { from: a.starts[first]!, to: a.starts[last + 1]! }, piecesOf([...Array.from({ length: first }, () => -1), ...drawings], a.starts, b.starts));
        more ||= first < shot[0] || last > shot[1];
        onStep(step / steps, { pieces, more });
    };

    // Le passage de l'image montrée. Un plan voisin qui n'avait aucun dessin n'en reçoit pas : la recherche se trompe rarement là-dessus.
    const steady = drawing === null ? null : steadyIn(scene, shot, points);
    const steadyShot: Shot | null = steady && [steady.first, steady.first + steady.drawings.length - 1];
    const own = drawing === null ? null : steadyShot ? { first: steadyShot[0], last: steadyShot[1], sure: steadyShot } : passageAt(lines, shown) ?? { first: shot[0], last: shot[1], sure: shot };
    const had = ([first, last]: Shot) => before.slice(first, last + 1).some(other => other >= 0);
    const parts = own && !steady ? partsOf(scene, own, image => !bare.includes(image) && (!had(shot) || had(shotOf(scene, image)))) : [];

    // Les autres morceaux : ceux qui avaient la même erreur que l'image montrée, et ceux qui vont nettement mieux ailleurs.
    const passages = passagesOf(scene, before);
    const lineAt = (image: number) => lines.findIndex(({ first, last }) => within([first, last], image));
    const elsewhere = points.map(({ image }): Shot => (within(shot, image) ? [image, image] : shotOf(scene, image)));
    const touched = (image: number) => (own && within([own.first, own.last], image)) || elsewhere.some(other => within(other, image));
    // « Aucun dessin ici » ne vaut que pour les dessins de cette scène : ceux d'une autre, dans le même plan, sont peut-être bons.
    const sceneOf = (image: number) => (before[image]! < 0 ? -1 : scene.drawnCuts.findLastIndex(cut => cut <= before[image]!));
    const isOther = (image: number) => drawing === null && sceneOf(shown) >= 0 && sceneOf(image) >= 0 && sceneOf(image) !== sceneOf(shown);
    const empty = drawing === null ? emptyAround(shot, marks.at(-1)!, points) : null;
    const others: { part: Shot; line: Line | undefined; key: string }[] = [];
    for (const image of all) {
        if (touched(image)) continue;
        const at = empty && within(empty, image) && !isOther(image) ? -1 : lineAt(image);
        const key = `${at} ${passages[image]} ${within(shot, image)} ${isOther(image)}`;
        const last = others.at(-1);
        if (last && last.key === key && last.part[1] === image - 1) last.part[1] = image;
        else others.push({ part: [image, image], line: lines[at], key });
    }
    steps += parts.length + others.filter(({ line }) => line).length;
    onStep(step / steps);

    if (steady && steadyShot) put(steadyShot, steady.drawings.map((other, at) => (bare.includes(steady.first + at) ? -1 : other)));
    else if (own) {
        const uneven = points.some(({ slack }) => slack === Infinity);
        const firm = points.some(({ image, slack }) => image === shown && slack <= CAREFUL);
        const done: { part: Shot; found: Followed }[] = [];
        const isFree = () => isLively(done.map(({ found }) => found), uneven ? UNEVEN : LIVELY);
        const follow = async (part: Shot, from: Start) => {
            const found = await followIn(scene, part, own.sure, { ...from, firm }, points);
            step++;
            done.push({ part, found });
            put(part, drawingsOf(found, isFree()));
            return found.straight?.ends ?? [from.offset, from.offset];
        };
        // En s'éloignant de cette image, des deux côtés à la fois ; chaque morceau reprend l'écart de son voisin.
        const middle = parts.findIndex(part => within(part, shown));
        const [start, end] = await follow(parts[middle]!, { offset: middleOf(b, drawing!) - middleOf(a, shown) });
        const onward = async (toward: 1 | -1, offset: number) => {
            for (let at = middle + toward; parts[at]; at += toward) offset = (await follow(parts[at]!, { offset, side: toward > 0 ? 'before' : 'after' }))[toward > 0 ? 1 : 0]!;
        };
        await Promise.all([onward(1, end!), onward(-1, start!)]);
        for (const { part, found } of done) put(part, drawingsOf(found, isFree()));
    }

    const used = new Set(own ? now.slice(own.first, own.last + 1) : []);
    /** Un autre morceau a-t-il la même erreur, ou irait-il nettement mieux ailleurs ? */
    const isWrong = (images: number[], same: boolean, { offset }: Line) => {
        const old = images.filter(image => before[image]! >= 0);
        if (!old.length && !within(shot, images[0]!)) return false;
        const target = (image: number) => imageAt(b, middleOf(a, image) + offset);
        const gaps = old.map(image => Math.abs(before[image]! - target(image))).sort((x, y) => x - y);
        if (old.length > images.length / 2 && gaps[gaps.length >> 1]! <= (same ? CLOSE : REACH)) return false;
        if (same) return true;
        const fit = (image: number, other: number) => route.fit(sampleOf(a, image), sampleOf(b, other));
        return images.reduce((sum, image) => sum + fit(image, target(image)) - (before[image]! < 0 ? EXPECTED : Math.max(EXPECTED, fit(image, before[image]!))), 0) * FRAME / STEP >= JUMP_COST;
    };
    /** Les dessins du plan montré quittent les autres endroits qui leur ressemblent moins ; le reste de ces passages ne bouge pas. */
    const dropTwice = () => {
        const fit = (image: number, other: number) => route.fit(sampleOf(a, image), sampleOf(b, other));
        const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
        const inOwn = (image: number) => within([own!.first, own!.last], image);
        const home = new Map(all.filter(image => inOwn(image) && now[image]! >= 0).map(image => [now[image]!, image]));
        const places = passagesOf(scene, now);
        const isTwice = (image: number) => !inOwn(image) && !elsewhere.some(other => within(other, image)) && home.has(now[image]!);
        for (let first = 0; first < all.length; first++) {
            if (!isTwice(first)) continue;
            let last = first;
            while (isTwice(last + 1) && places[last + 1] === places[first]) last++;
            const run = all.slice(first, last + 1);
            const [here, there] = [mean(run.map(image => fit(image, now[image]!))), mean(run.map(image => fit(home.get(now[image]!)!, now[image]!)))];
            if (run.length >= TWICE && here < Math.max(EXPECTED, there * AS_GOOD)) {
                // Quelques images qui resteraient seules après elles sont du même plan de dessins.
                let end = last;
                while (all[end + 1] !== undefined && !inOwn(end + 1) && places[end + 1] === places[first] && now[end + 1]! >= 0) end++;
                if (end - last < HOLE) last = end;
                put([first, last], all.slice(first, last + 1).map(() => -1));
            }
            first = last;
        }
    };
    const placed = points.toSorted((x, y) => x.image - y.image);
    /**
     * Des dessins de la scène montrée, restés à un endroit où ils iraient à rebours : après un dessin montré, mais avant lui dans
     * l'animation, ou l'inverse. C'est l'ancien calage qui se trompait de moment, sauf si la scène se répète vraiment.
     */
    const dropBackward = () => {
        const shownScenes = placed.map(point => sceneAt(point.drawing));
        const [lowest, highest] = [Math.min(...shownScenes), Math.max(...shownScenes)];
        const isBackward = (image: number) => {
            const other = now[image]!;
            if (other < 0 || within([own!.first, own!.last], image) || elsewhere.some(part => within(part, image))) return false;
            if (sceneAt(other) < lowest || sceneAt(other) > highest) return false;
            const near = placed.reduce((best, point) => (Math.abs(point.image - image) < Math.abs(best.image - image) ? point : best));
            return image < near.image ? other >= near.drawing : other <= near.drawing;
        };
        const fit = (image: number, other: number) => route.fit(sampleOf(a, image), sampleOf(b, other));
        const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
        /** Ressemblance là où le visiteur a montré ces dessins, et dans tout leur plan s'il est connu : quelques images seules jugent mal. */
        const there = Math.max(mean(placed.map(point => fit(point.image, point.drawing))), steady ? mean(steady.drawings.map((other, at) => fit(steady.first + at, other))) : -Infinity);
        /** Ressemblance de ces mêmes dessins à leur vraie place, quand tout le plan montré est connu. */
        const atHome = (run: number[]) => (steady ? mean(run.map(image => {
            const home = steady.drawings.reduce((best, other, at) => (Math.abs(other - now[image]!) < Math.abs(steady.drawings[best]! - now[image]!) ? at : best), 0);
            return fit(steady.first + home, now[image]!);
        })) : -Infinity);
        const places = passagesOf(scene, now);
        for (let first = 0; first < all.length; first++) {
            if (!isBackward(first)) continue;
            let last = first;
            while (isBackward(last + 1) && places[last + 1] === places[first]) last++;
            const run = all.slice(first, last + 1);
            const here = mean(run.map(image => fit(image, now[image]!)));
            if (here < Math.max(EXPECTED, there * AS_GOOD, atHome(run) * AS_GOOD)) put([first, last], run.map(() => -1));
            first = last;
        }
    };
    /**
     * Des dessins qui débordent de quelques images sur le plan d'à côté, sans changer de scène ni le remplir : ils
     * s'arrêtent avec le plan montré. Sinon, la comparaison commencerait ou finirait sur des images qui n'ont rien à voir.
     */
    const dropOverflow = () => {
        for (const [toward, edge] of [[-1, shot[0]], [1, shot[1]]] as const) {
            if (now[edge]! < 0) continue;
            const run: number[] = [];
            for (let image = edge + toward; now[image] !== undefined && now[image]! >= 0 && sceneAt(now[image]!) === sceneAt(now[edge]!) && run.length <= EXTEND; image += toward) run.push(image);
            // Plus long, reconnu, ou déjà là avant ce choix : ce n'est pas un débordement.
            if (!run.length || run.length > EXTEND || run.some(image => placed.some(point => point.image === image) || before[image] === now[image])) continue;
            // Un petit plan qui a tous ses dessins, et leur ressemble : il est à eux.
            const next = shotOf(scene, edge + toward);
            const isWhole = run.at(-1) === next[toward > 0 ? 1 : 0];
            if (isWhole && run.reduce((sum, image) => sum + route.fit(sampleOf(a, image), sampleOf(b, now[image]!)), 0) / run.length >= EXPECTED) continue;
            put([Math.min(...run), Math.max(...run)], run.toSorted((x, y) => x - y).map(image => (before[image]! >= 0 && sceneAt(before[image]!) !== sceneAt(now[edge]!) ? before[image]! : -1)));
        }
    };
    /** Entre deux images montrées, un trou très court fait partie du passage : ses dessins avancent d'un bord à l'autre. */
    const fillHoles = () => {
        placed.slice(1).forEach((after, index) => {
            const before = placed[index]!;
            if (after.drawing <= before.drawing) return;
            for (let first = before.image + 1; first < after.image; first++) {
                if (now[first]! >= 0) continue;
                let last = first;
                while (now[last + 1]! < 0) last++;
                const [from, to] = [now[first - 1]!, now[last + 1]!];
                const hole = all.slice(first, last + 1);
                if (last < after.image && hole.length <= HOLE && from >= 0 && to > from && !hole.some(image => bare.includes(image)))
                    put([first, last], hole.map((_, at) => Math.round(from + (to - from) * (at + 1) / (hole.length + 1))));
                first = last;
            }
        });
    };
    const far = ([first, last]: Shot) => Math.max(first - shown, shown - last);
    // Tous à la fois, en commençant par les plus proches.
    await Promise.all(others.sort((x, y) => far(x.part) - far(y.part)).map(async ({ part, line }) => {
        const images = all.slice(part[0], part[1] + 1);
        const same = !isOther(part[0]) && (passages[part[0]] === passages[shown] || within(shot, part[0]));
        if (!line) {
            // Sans dessin d'après tout le clip : le même passage que l'image montrée, ou des dessins qui viennent de trouver leur vraie place.
            const old = images.filter(image => before[image]! >= 0);
            if (old.length && (same || old.every(image => used.has(before[image]!)))) put(part, images.map(() => -1));
            return;
        }
        if (isWrong(images, same, line)) {
            const found = await followIn(scene, part, line.sure, { offset: line.offset }, points);
            put(part, drawingsOf(found, isLively([found])));
        }
        onStep(++step / steps);
    }));
    if (own) {
        dropTwice();
        dropBackward();
        fillHoles();
        if (drawing !== null) dropOverflow();
        if (drawing !== null) {
            const next = [...now];
            const part = carryOn(scene, next, { image: shown, drawing }, points, image => bare.includes(image));
            if (part) put(part, next.slice(part[0], part[1] + 1));
        }
    }
}
