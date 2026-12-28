/**
 * Redresse un calage trouvé tout seul. Image par image, la recherche hésite souvent entre deux dessins voisins ; presque toujours, ils
 * avancent pourtant comme l'animation : on suit chaque passage comme si un visiteur en avait montré le milieu.
 */
import { FRAME } from '@/lib/frame-rate';
import { imageAt, middleOf, type Exact, type Film } from '@/lib/exact-poses';
import { CAREFUL, straightPath, type Shot, type Start } from '@/lib/part-search';
import { REACH } from '@/lib/poses';
import { HOLE, partsOf, passagesOf } from '@/lib/realign';

/** Images qui avancent ensemble, et leur avance habituelle en secondes. */
interface Span { first: number; last: number; count: number; offset: number }
/** Plus court, un passage ne sert pas de repère. */
const LEAST = 8;

function spansOf(a: Film, b: Film, drawings: number[]): Span[] {
    const passages = passagesOf({ a, b }, drawings);
    const own = new Map<number, number[]>();
    drawings.forEach((drawing, image) => {
        if (drawing < 0) return;
        const images = own.get(passages[image]!);
        if (images) images.push(image); else own.set(passages[image]!, [image]);
    });
    return [...own.values()].map(images => {
        const offsets = images.map(image => middleOf(b, drawings[image]!) - middleOf(a, image)).sort((x, y) => x - y);
        return { first: images[0]!, last: images.at(-1)!, count: images.length, offset: offsets[offsets.length >> 1]! };
    });
}

/** Le plus long passage avec ceux d'à côté qui ont presque la même avance ; puis pareil avec ce qui reste. */
function groupsOf(spans: Span[]): { base: Span; spans: Span[] }[] {
    const left = new Set(spans);
    return [...spans].sort((x, y) => y.count - x.count).flatMap(base => {
        if (base.count < LEAST || !left.has(base)) return [];
        const follows = (next: Span | undefined, before: Span | undefined, after: Span | undefined) =>
            next && left.has(next) && before && after && after.first - before.last - 1 <= HOLE && Math.abs(next.offset - base.offset) <= (REACH + 0.5) * FRAME;
        let [from, to] = [spans.indexOf(base), spans.indexOf(base)];
        while (follows(spans[from - 1], spans[from - 1], spans[from])) from--;
        while (follows(spans[to + 1], spans[to], spans[to + 1])) to++;
        const group = spans.slice(from, to + 1);
        for (const span of group) left.delete(span);
        return [{ base, spans: group }];
    });
}

/** Ce que la recherche gagne, par image, à ne pas suivre l'animation : au-dessus, dans tout le passage ou dans un plan, ses dessins ont leur propre rythme. */
const OWN_PACE = 0.055;
/**
 * Un même écart, image après image, n'est pas une hésitation : la recherche a raison contre le chemin droit s'il dure, ou s'il ressemble
 * nettement mieux. Vérifié à l'œil sur 13 vraies paires.
 */
const LASTING = 12;
const SHORTEST = 4;
const PROOF = 0.4;
/** Écart d'un seul dessin : sous TIE, deux dessins se valent ; au moins deux images doivent les départager, toutes dans le même sens. */
const TIE = 0.05;
const CLEAR = 0.15;
const SURE = 6;
/** Une pose tenue interrompt souvent l'écart, le temps d'une ou deux images. */
const PAUSE = 3;
/** Un passage s'arrête souvent à quelques images du changement de plan : ses dessins vont jusque-là. */
const EXTEND = 16;

/**
 * Un plan des dessins souvent plus court que celui de l'animation : tant que celle-ci n'a pas changé de plan, et que la recherche non
 * plus, le chemin droit reste sur le dernier dessin du plan.
 */
function stayInShot({ drawings: before, noteOf, cuts }: Exact, now: number[]): Set<number> {
    const held = new Set<number>();
    const ends = [...cuts.a, before.length];
    for (const [at, start] of cuts.a.entries()) {
        const over = cuts.b.find(cut => cut > now[start]!);
        if (now[start]! < 0 || over === undefined) continue;
        const images = Array.from({ length: ends[at + 1]! - start }, (_, index) => start + index).filter(image => now[image]! >= over);
        const known = images.filter(image => before[image]! >= 0);
        const gain = known.reduce((sum, image) => sum + (noteOf(image, over - 1) ?? 0) - (noteOf(image, now[image]!) ?? 0), 0);
        if (known.length > CAREFUL && known.every(image => before[image]! < over) && gain > 0) for (const image of images) {
            now[image] = over - 1;
            held.add(image);
        }
    }
    return held;
}

/** Rend à la recherche, plan par plan, les images où elle avait raison contre le chemin droit. */
function keepRight(a: Film, b: Film, { drawings: before, noteOf, cuts }: Exact, now: number[]) {
    const straight = [...now];
    const offsetOf = (image: number) => middleOf(b, before[image]!) - middleOf(a, image);
    const differs = (image: number) => before[image]! >= 0 && straight[image]! >= 0 && before[image] !== straight[image];
    const gainOf = (images: number[]) => images.reduce((sum, image) => sum + (noteOf(image, before[image]!) ?? 0) - (noteOf(image, straight[image]!) ?? 0), 0);
    const kept = new Set<number>();
    const ends = [...cuts.a, before.length];
    for (const [at, start] of cuts.a.entries()) {
        const end = ends[at + 1]!;
        // Le chemin droit change de plan avec l'animation, et la recherche montre encore le plan d'avant : elle s'y est perdue.
        const cut = start && cuts.b.find(drawing => Math.abs(drawing - straight[start]!) <= CAREFUL);
        const late = before[start + CAREFUL + 1]!;
        if (cut && late >= 0 && late < cut) continue;

        const other = Array.from({ length: end - start }, (_, index) => start + index).filter(differs);
        if (gainOf(other) >= OWN_PACE * (end - start)) {
            for (const image of other) kept.add(image);
            continue;
        }
        const left = new Set(other);
        for (const first of left) {
            const run = [first];
            for (const image of left) {
                if (image > run.at(-1)! + PAUSE) break;
                if (image > first && Math.abs(offsetOf(image) - offsetOf(first)) < 0.75 * FRAME) run.push(image);
            }
            for (const image of run) left.delete(image);
            const gain = gainOf(run);
            // Un dessin tenu se note comme son voisin : seules les images où la pose change les départagent.
            const wins = run.map(image => gainOf([image])).filter(own => Math.abs(own) > TIE);
            const clear = run.length >= SURE && run.every(image => Math.abs(before[image]! - straight[image]!) === 1) && wins.length >= 2 && wins.every(own => own > 0) && gain >= CLEAR;
            if (gain >= 0 && run.length >= LASTING || (gain >= PROOF || clear) && run.length >= SHORTEST) for (const image of run) kept.add(image);
        }
    }
    for (const image of kept) now[image] = before[image]!;
    // Autour, le chemin droit ne doit pas revenir en arrière, ni dépasser ce qui suit.
    const settle = (from: number, step: 1 | -1) => {
        for (let image = from + step; differs(image) && !kept.has(image) && (now[image]! - now[image - step]!) * step < 0; image += step) now[image] = before[image]!;
    };
    for (const image of kept) {
        settle(image, 1);
        settle(image, -1);
    }
    // Un trou n'est comblé que si le chemin droit est gardé des deux côtés.
    for (let image = 0; image < now.length; image++) {
        const start = image;
        while (before[image]! < 0) image++;
        if (image > start && (kept.has(start - 1) || kept.has(image))) now.fill(-1, start, image);
    }
}

/** Dessin de chaque image, redressé, d'après ce que la recherche a trouvé. */
export function straighten(a: Film, b: Film, { drawings: before, noteOf, cuts }: Exact): number[] {
    const scene = { a, b, cuts: cuts.a };
    const now = [...before];
    let held = new Set<number>();
    const ends = [...cuts.a, a.images.length];
    const shotOf = (drawing: number) => cuts.b.findLastIndex(cut => cut <= drawing);
    const extend = (image: number, toward: 1 | -1, offset: number) => {
        const edge = toward > 0 ? ends.find(cut => cut > image)! - 1 : ends.findLast(cut => cut <= image)!;
        if (Math.abs(edge - image) > EXTEND) return;
        for (let next = image + toward; (edge - next) * toward >= 0 && now[next]! < 0; next += toward) {
            if (held.has(image)) {
                now[next] = now[image]!;
                continue;
            }
            const time = middleOf(a, next) + offset;
            if (time < 0 || time >= b.starts.at(-1)!) return;
            const [from, to] = [now[next - toward]!, imageAt(b, time)];
            if (shotOf(from) !== shotOf(to)) return;
            now[next] = to;
        }
    };
    const offsetOf = (image: number) => middleOf(b, now[image]!) - middleOf(a, image);
    const redone = groupsOf(spansOf(a, b, before)).map(({ base, spans }) => {
        const [first, last] = [spans[0]!.first, spans.at(-1)!.last];
        const parts = partsOf(scene, { first, last }, () => true);
        const straight = new Map<number, number>();
        const follow = (part: Shot, from: Start) => {
            const { drawings, ends } = straightPath(scene, part, from, (index, drawing) => noteOf(part[0] + index, drawing), cuts.b)!;
            drawings.forEach((drawing, index) => straight.set(part[0] + index, drawing));
            return ends;
        };
        // Du milieu du plus long passage vers les deux bords : chaque morceau reprend l'avance de son voisin.
        const center = (base.first + base.last) >> 1;
        const middle = parts.findIndex(([, end]) => center <= end);
        let [early, late] = follow(parts[middle]!, { offset: base.offset });
        for (const part of parts.slice(middle + 1)) late = follow(part, { offset: late, side: 'before' })[1];
        for (const part of parts.slice(0, middle).reverse()) early = follow(part, { offset: early, side: 'after' })[0];
        return { first, last, spans, straight, early, late };
    });
    for (const { first, last, spans, straight } of redone) {
        const gain = [...straight].reduce((sum, [image, drawing]) => {
            const old = before[image]!;
            return old < 0 || Math.abs(old - drawing) <= CAREFUL ? sum : sum + (noteOf(image, old) ?? 0) - (noteOf(image, drawing) ?? 0);
        }, 0);
        if (gain >= OWN_PACE * (last - first + 1)) continue;
        // Entre deux passages réunis, les dessins continuent ; ce qui n'en avait pas au milieu d'un passage n'en reçoit pas.
        const between = (image: number) => spans.some((span, at) => image > span.last && image < (spans[at + 1]?.first ?? 0));
        for (const [image, drawing] of straight) if (before[image]! >= 0 || between(image)) now[image] = drawing;
    }
    held = stayInShot({ drawings: before, noteOf, cuts }, now);
    keepRight(a, b, { drawings: before, noteOf, cuts }, now);
    for (const { first, last, early, late } of redone) {
        extend(first, -1, now[first] === before[first] ? offsetOf(first) : early);
        extend(last, 1, now[last] === before[last] ? offsetOf(last) : late);
    }
    return now;
}
