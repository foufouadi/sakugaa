/**
 * Complète un calage à partir d'une image montrée par le visiteur : « ce dessin va avec cette image », ou « aucun dessin
 * ici ». On suit tout le clip en passant par là : le passage de cette image est recalé, puis ce qui avait la même erreur.
 * Le reste ne bouge pas.
 */
import { piecesOf } from '@/lib/drawings';
import { FRAME } from '@/lib/exact-edges';
import { imageAt, middleOf, type Film } from '@/lib/exact-poses';
import { ratioOf, type Framing } from '@/lib/framing';
import { framingOf, PartSearch, placeOf, type Beside, type Followed, type Knot, type Point, type Scene, type Shot } from '@/lib/part-search';
import { placeFor, replacePart, type Piece } from '@/lib/pieces';
import { REACH, wholeFraming } from '@/lib/poses';
import { EXPECTED, JUMP_COST, routeThrough, sampleOf, samplesOf, STEP, type Route } from '@/lib/route';

/** Cette image de l'animation va avec ce dessin ; null : elle n'en a pas. */
export interface Mark { image: number; drawing: number | null }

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
async function linesThrough({ a, b, cuts, run }: Scene, marks: Mark[], framings: Framing[]): Promise<{ lines: Line[]; route: Route }> {
    const ratio = ratioOf(a.images[0]!);
    const { features } = await run.search({ images: samplesOf(a), framing: wholeFraming, ratio });
    const known = new Map(marks.map(({ image, drawing }) => [sampleOf(a, image), drawing === null ? -1 : sampleOf(b, drawing)]));
    const tables = await Promise.all(framings.map(async framing => (await run.search({ images: samplesOf(b), framing, ratio, against: features })).found!.table));
    const route = routeThrough(tables, known, features.length);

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
function partsOf({ cuts }: Scene, { first, last }: Line): Shot[] {
    const parts: Shot[] = [];
    let start = first;
    for (let end = first; end <= last; end++) {
        const length = end - start + 1;
        const done = length >= MAX_PART || (length >= MIN_PART && cuts.includes(end + 1) && last - end >= MIN_PART);
        if (end < last && !done) continue;
        parts.push([start, end]);
        start = end + 1;
    }
    return parts;
}

/** Écart d'une image à la suivante, et trou, en images, au-delà desquels ce n'est plus le même passage. */
const SLIP = 3;
const HOLE = 12;

/** Numéro du passage de chaque image : les dessins y avancent sans sauter, ou bien il n'y en a pas. */
function passagesOf({ a, b }: Scene, drawings: number[]): number[] {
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
const LIVELY = 0.03;
const MIN_JUDGED = 24;
/** Un seul rythme pour tout le passage, jugé sur ce qu'on en connaît. */
const isLively = (parts: Followed[]) => parts.reduce((sum, { gain }) => sum + gain, 0) >= LIVELY * Math.max(MIN_JUDGED, parts.reduce((sum, { fine }) => sum + fine.length, 0));

/** Dessins d'un morceau de ce passage, au rythme de l'animation et à leur propre rythme. */
async function followIn(scene: Scene, part: Shot, line: Line, points: Point[], beside: Beside): Promise<Followed> {
    const { a, b } = scene;
    const inside = points.filter(({ image }) => within(part, image));
    const length = part[1] - part[0] + 1;
    const search = async () => {
        const some = [0.2, 0.5, 0.8].map(at => part[0] + Math.floor(at * length)).map(image => ({ image, drawing: imageAt(b, middleOf(a, image) + line.offset) }));
        const framing = await framingOf(scene, part, [...inside, ...some]);
        return new PartSearch(scene, framing).follow(part, line.offset, inside, [line.sure[0] < part[0], line.sure[1] > part[1]], beside);
    };
    const known = followed.get(a) ?? new Map<string, Followed>();
    followed.set(a, known);
    const key = JSON.stringify([part, line.sure, inside, ...[line.offset, beside.before, beside.after].map(offset => offset !== undefined && Math.round(offset / FRAME))]);
    const again = known.get(key);
    if (again) return again;
    const { fine, ...found } = await search();
    // Des images trop sombres ou trop vides pour être sûr, au milieu d'un passage : les dessins y continuent.
    const filled = fine.map((drawing, index) => {
        if (drawing >= 0 || !within(line.sure, part[0] + index)) return drawing;
        const sides = [fine.findLastIndex((other, at) => at < index && other >= 0), fine.findIndex((other, at) => at > index && other >= 0)].filter(at => at >= 0);
        const knots = sides.map((at): Knot => [middleOf(a, part[0] + at), middleOf(b, fine[at]!)]);
        return imageAt(b, placeOf(knots.length ? knots : [[0, line.offset]], middleOf(a, part[0] + index)));
    });
    known.set(key, { ...found, fine: filled });
    return { ...found, fine: filled };
}
const drawingsOf = ({ fine, straight }: Followed, lively: boolean) => (straight && !lively ? straight : fine);

/** Écart, en images, au-dessous duquel un calage est déjà le bon. */
const CLOSE = 2;
/** Images d'un calage regardées pour retrouver le cadrage de ses dessins. */
const SAMPLED = 3;

/**
 * Calage corrigé par la dernière de ces images montrées par le visiteur (« marks », dans l'ordre où il les a montrées). Un plan
 * qu'il a déjà touché, ailleurs, ne bouge plus tout seul. « onStep » donne la part déjà calculée et, dès qu'un passage change,
 * le nouveau calage ; « more » : d'autres plans que le sien ont bougé.
 */
export async function realign(scene: Scene, base: Piece[] | null, marks: Mark[], onStep: (share: number, change?: { pieces: Piece[]; more: boolean }) => void): Promise<void> {
    const { a, b } = scene;
    const { image: shown, drawing } = marks.at(-1)!;
    const shot = shotOf(scene, shown);
    // Il a pu changer d'avis sur une image : seul son dernier choix compte.
    const chosen = marks.filter(({ image }, at) => !marks.slice(at + 1).some(other => other.image === image));
    const points = chosen.filter((mark): mark is Point => mark.drawing !== null).sort((x, y) => x.image - y.image);

    // Un calage peut continuer au-delà de la fin : ce bout resterait seul, et fausserait le passage à comparer.
    let pieces = replacePart(base ?? [], { from: a.starts.at(-1)!, to: Infinity }, []);
    const before = drawnBy(scene, pieces);
    const all = a.images.map((_, image) => image);
    const drawn = all.filter(image => before[image]! >= 0).map(image => ({ image, drawing: before[image]! }));
    // Aucun dessin montré, et aucun ailleurs : il n'y a rien à calculer.
    if (!points.length && !drawn.length) return;
    const guides = points.length ? points.filter(({ image }) => image === shown) : drawn.filter(({ image }) => !within(shot, image));
    const guide = guides.length ? guides : points.length ? points : drawn;
    const framing = await framingOf(scene, [0, a.images.length - 1], guide.filter((_, at) => at % Math.ceil(guide.length / SAMPLED) === 0));

    const { lines, route } = await linesThrough(scene, chosen, [framing, wholeFraming]);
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

    // Le passage de l'image montrée, en s'éloignant d'elle ; chaque morceau reprend l'écart de son voisin.
    const own = drawing === null ? null : lines.find(({ first, last }) => within([first, last], shown)) ?? { first: shot[0], last: shot[1], sure: shot, offset: middleOf(b, drawing) - middleOf(a, shown) };
    const passages = passagesOf(scene, before);
    const beside = [shown - 1, shown + 1].filter(image => image >= 0 && image < all.length);
    const inside = beside.filter(image => within(shot, image));
    const wrong = new Set((inside.length ? inside : beside).map(image => passages[image]!));
    const lineOf = (image: number) => lines.findIndex(({ first, last }) => within([first, last], image));
    const touched = (image: number) => (own && within([own.first, own.last], image)) || points.some(point => point.image !== shown && within(shotOf(scene, image), point.image));
    const others: { part: Shot; key: string }[] = [];
    for (const image of all) {
        if (touched(image)) continue;
        const key = `${lineOf(image)} ${passages[image]} ${within(shot, image)}`;
        const last = others.at(-1);
        if (last && last.key === key && last.part[1] === image - 1) last.part[1] = image;
        else others.push({ part: [image, image], key });
    }
    const parts = own ? partsOf(scene, own) : [];
    steps += parts.length + others.filter(({ part }) => lineOf(part[0]) >= 0).length;
    onStep(step / steps);

    if (own) {
        const middle = parts.findIndex(part => within(part, shown));
        const done: { part: Shot; found: Followed }[] = [];
        const offsetAt = (image: number) => (image < own.first || image > own.last || now[image]! < 0 ? undefined : middleOf(b, now[image]!) - middleOf(a, image));
        const follow = async (part: Shot | undefined, side?: 'before' | 'after') => {
            if (!part) return;
            const known: Beside = {};
            for (const [key, image] of [['before', part[0] - 1], ['after', part[1] + 1]] as const) {
                const offset = offsetAt(image);
                // Un voisin pas encore corrigé ne compte que s'il a déjà presque le même écart.
                if (offset !== undefined && (key === side || Math.abs(offset - own.offset) <= CLOSE * FRAME)) known[key] = offset;
            }
            const found = await followIn(scene, part, { ...own, offset: (side && known[side]) ?? own.offset }, points, known);
            step++;
            done.push({ part, found });
            put(part, drawingsOf(found, isLively(done.map(item => item.found))));
        };
        await follow(parts[middle]);
        for (let far = 1; far < parts.length; far++) {
            await follow(parts[middle + far], 'before');
            await follow(parts[middle - far], 'after');
        }
        const lively = isLively(done.map(({ found }) => found));
        for (const { part, found } of done) put(part, drawingsOf(found, lively));
    }

    const used = new Set(own ? now.slice(own.first, own.last + 1) : []);
    const far = ([first, last]: Shot) => Math.max(first - shown, shown - last);
    // Ailleurs : ce qui avait la même erreur suit, ce qui va nettement mieux aussi, et le reste ne bouge pas.
    for (const { part } of others.sort((x, y) => far(x.part) - far(y.part))) {
        const images = all.slice(part[0], part[1] + 1);
        const line = lines[lineOf(part[0])];
        const same = wrong.has(passages[part[0]]!) || within(shot, part[0]);
        const old = images.filter(image => before[image]! >= 0);
        if (!line) {
            // Sans dessin d'après tout le clip : le même passage que l'image montrée, ou des dessins qui viennent de trouver leur vraie place.
            if (old.length && (same || old.every(image => used.has(before[image]!)))) put(part, images.map(() => -1));
            continue;
        }
        onStep(step++ / steps);
        const target = (image: number) => imageAt(b, middleOf(a, image) + line.offset);
        const gaps = old.map(image => Math.abs(before[image]! - target(image))).sort((x, y) => x - y);
        if (old.length > images.length / 2 && gaps[gaps.length >> 1]! <= (same ? CLOSE : REACH)) continue;
        if (!same) {
            const fit = (image: number, other: number) => route.fit(sampleOf(a, image), sampleOf(b, other));
            const gain = images.reduce((sum, image) => sum + fit(image, target(image)) - (before[image]! < 0 ? EXPECTED : Math.max(EXPECTED, fit(image, before[image]!))), 0) * FRAME / STEP;
            if (gain < JUMP_COST) continue;
        }
        const found = await followIn(scene, part, line, points, {});
        put(part, drawingsOf(found, isLively([found])));
    }
}
