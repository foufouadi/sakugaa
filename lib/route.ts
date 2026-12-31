/**
 * Suit tout le clip d'un coup, en passant par les images que le visiteur a montrées : pour chaque image, le dessin le plus
 * probable. Avancer ensemble ne coûte rien, sauter ailleurs coûte cher, comme pour la recherche automatique.
 */
import type { Table } from '@/lib/align-shots';
import { FRAME } from '@/lib/frame-rate';
import { imageAt, middleOf, type Film } from '@/lib/exact-poses';

/** Une image sur deux suffit pour trouver le chemin ; il se règle ensuite à l'image près. */
export const STEP = 2 * FRAME;
/** Au-delà de deux minutes et demie, seul le plan montré est corrigé. */
const MAX_SAMPLES = 1800;
const countOf = ({ starts }: Film) => Math.min(MAX_SAMPLES, Math.max(1, Math.ceil((starts.at(-1)! - FRAME / 2) / STEP)));
export const samplesOf = (film: Film) => Array.from({ length: countOf(film) }, (_, at) => film.images[imageAt(film, FRAME / 2 + at * STEP)]!);
export const sampleOf = (film: Film, image: number) => Math.floor(middleOf(film, image) / STEP);

const FLOOR = -1.5;
const CAP = 3;
/** Ressemblance attendue d'un bon dessin : au-dessous, mieux vaut dire qu'il n'y en a pas. */
export const EXPECTED = 0.6;
/** Mesuré sur de vrais clips : moins cher, un plan sans dessin prend ceux d'un autre. */
export const JUMP_COST = 14;
/** Les dessins des autres plans n'ont pas toujours le même cadrage : un autre peut servir, s'il va bien mieux. */
const OTHER_FRAMING = 0.6;
/** Revenir en arrière dans les dessins est rare : il faut un long passage qui ressemble vraiment. */
const BACK_COST = 14;

/** Un dessin montré doit être sur le chemin, ou tout près : quelques images de différence ne font pas un autre passage. */
const FAR = 4;
const OFF_COST = 10;

export interface Route {
    /** Dessin de chaque image ; -1 quand il n'y en a pas. */
    path: number[];
    score: number;
    /** Ressemblance de cette image avec ce dessin, au-delà de l'habitude. */
    fit: (image: number, drawing: number) => number;
}

/** D'où vient le meilleur chemin : du dessin juste avant, du début du clip, ou du rang d'un autre dessin. */
const ALONG = -2;
const START = -1;

/** « tables » : une par cadrage, le plus probable d'abord ; « sure » : les suivants qui sont aussi sûrs que lui ; « known » : dessins montrés, -1 pour une image qui n'en a pas. */
export function routeThrough(tables: Table[], known: Map<number, number>, images: number, sure = 1): Route {
    const fits = new Float32Array(tables[0]!.excess.length).fill(FLOOR);
    tables.forEach(({ excess, deviation }, at) => {
        const less = at < sure ? 0 : OTHER_FRAMING;
        for (let cell = 0; cell < fits.length; cell++) fits[cell] = Math.min(CAP, Math.max(fits[cell]!, excess[cell]! / deviation - less));
    });
    const drawings = fits.length / images;
    const fit = (image: number, drawing: number) => fits[image * drawings + drawing]!;
    // Meilleure note en montrant ce dessin, puis en l'ayant montré en dernier, sans rien à montrer depuis.
    let shown = new Float64Array(drawings).fill(-Infinity);
    let next = new Float64Array(drawings);
    const passed = new Float64Array(drawings).fill(-Infinity);
    /** Rien n'a encore été montré. */
    let start = 0;
    const from = new Int32Array(images * drawings);
    const rests = new Uint8Array(images * drawings);
    const top = () => passed.reduce((best, score, at) => (score > passed[best]! ? at : best), 0);
    for (let image = 0; image < images; image++) {
        const wanted = known.get(image);
        const best = top();
        let earlier = -1;
        for (let drawing = 0; drawing < drawings; drawing++) {
            let enter = start - JUMP_COST;
            let origin = START;
            if (earlier >= 0 && passed[earlier]! - JUMP_COST > enter) { enter = passed[earlier]! - JUMP_COST; origin = earlier; }
            if (passed[best]! - JUMP_COST - BACK_COST > enter) { enter = passed[best]! - JUMP_COST - BACK_COST; origin = best; }
            if (drawing && shown[drawing - 1]! >= enter) { enter = shown[drawing - 1]!; origin = ALONG; }
            from[image * drawings + drawing] = origin;
            const far = wanted === undefined ? 0 : Math.abs(wanted - drawing);
            next[drawing] = far <= FAR ? enter - (far > 1 ? OFF_COST : 0) + fit(image, drawing) - EXPECTED : -Infinity;
            if (earlier < 0 || passed[drawing]! > passed[earlier]!) earlier = drawing;
        }
        [shown, next] = [next, shown];
        const drawn = wanted !== undefined && wanted >= 0;
        if (drawn) start = -Infinity;
        for (let drawing = 0; drawing < drawings; drawing++) {
            if (!drawn && passed[drawing]! >= shown[drawing]!) rests[image * drawings + drawing] = 1;
            else passed[drawing] = shown[drawing]!;
        }
    }

    const path = Array.from({ length: images }, () => -1);
    const last = top();
    const score = Math.max(start, passed[last]!);
    for (let image = images - 1, state = passed[last]! > start ? last : START, along = false; image >= 0 && state !== START; image--) {
        const at = image * drawings + state;
        if (!along && rests[at]) continue;
        path[image] = state;
        along = from[at] === ALONG;
        state = along ? state - 1 : from[at]!;
    }
    return { path, score, fit };
}
