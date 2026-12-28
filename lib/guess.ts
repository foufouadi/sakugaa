/**
 * Dessins proposés au visiteur pour l'image où il s'est arrêté : les plus ressemblants, chacun d'un autre moment. Il n'a plus
 * qu'à toucher le bon ; le calage se règle ensuite à l'image près (voir realign.ts).
 */
import type { Table } from '@/lib/align-shots';
import { imageAt, middleOf } from '@/lib/exact-poses';
import { likelyFramings, ratioOf, type Framing } from '@/lib/framing';
import { framingOf, type Point, type Scene } from '@/lib/part-search';
import { sampleOf, samplesOf, STEP } from '@/lib/route';

export const GUESSES = 5;
/** Images voisines, une sur deux, qui doivent aller avec les dessins voisins : une seule pose se ressemble trop souvent. */
const AROUND = [0, -1, 1, -2, 2, -3, 3];
const WEIGHTS = [1, 0.8, 0.8, 0.6, 0.6, 0.4, 0.4];
/** Deux propositions plus proches que ça montreraient la même chose. */
const APART = 4;
/** Une image sur huit suffit pour choisir le cadrage. */
const SPARSE = 4;
const KEPT = 2;

const every = <T>(items: T[], step: number) => items.filter((_, at) => at % step === 0);

export type Guess = (image: number) => number[];

/** « known » : quelques images du calage actuel, pour retrouver le cadrage exact des dessins. */
export async function prepareGuesses(scene: Scene, known: Point[]): Promise<Guess> {
    const { a, b, cuts, drawnCuts, run } = scene;
    const ratio = ratioOf(a.images[0]!);
    const [samplesA, samplesB] = [samplesOf(a), samplesOf(b)];
    const whole: Framing = { kind: 'whole', zoom: 1, dx: 0, dy: 0 };
    const tableOf = async (features: Float32Array[], drawings: typeof samplesB, framing: Framing) => (await run.search({ images: drawings, framing, ratio, against: features })).found!.table;

    // Le cadrage où chaque image trouve le mieux son dessin est le bon.
    const framings = [...(known.length ? [await framingOf(scene, [0, a.images.length - 1], known)] : []), ...likelyFramings(ratioOf(b.images[0]!), ratio)];
    const [few, fewDrawings] = [every(samplesA, SPARSE), every(samplesB, SPARSE)];
    const { features: sparse } = await run.search({ images: few, framing: whole, ratio });
    const judged = await Promise.all(framings.map(async framing => {
        const { excess, deviation } = await tableOf(sparse, fewDrawings, framing);
        let sum = 0;
        for (let image = 0; image < few.length; image++) sum += Math.max(...excess.subarray(image * fewDrawings.length, (image + 1) * fewDrawings.length)) / deviation;
        return { framing, value: sum / few.length };
    }));
    const best = judged.sort((x, y) => y.value - x.value).slice(0, KEPT);
    const { features } = await run.search({ images: samplesA, framing: whole, ratio });
    const tables: Table[] = await Promise.all(best.map(({ framing }) => tableOf(features, samplesB, framing)));

    const count = samplesB.length;
    const shotOf = (list: number[], order: number) => list.findLastIndex(cut => cut <= order);
    const shotsA = samplesA.map((_, at) => shotOf(cuts, imageAt(a, (at + 0.25) * STEP)));
    const shotsB = samplesB.map((_, at) => shotOf(drawnCuts, imageAt(b, (at + 0.25) * STEP)));
    return image => {
        const at = Math.min(samplesA.length - 1, sampleOf(a, image));
        const noteOf = ({ excess, deviation }: Table, drawing: number) => {
            let [sum, weight] = [0, 0];
            AROUND.forEach((step, index) => {
                const [x, y] = [at + step, drawing + step];
                if (shotsA[x] !== shotsA[at] || shotsB[y] !== shotsB[drawing]) return;
                sum += excess[x * count + y]! / deviation * WEIGHTS[index]!;
                weight += WEIGHTS[index]!;
            });
            return sum / weight;
        };
        const notes = samplesB.map((_, drawing) => ({ drawing, note: Math.max(...tables.map(table => noteOf(table, drawing))) })).sort((x, y) => y.note - x.note);
        const picked: typeof notes = [];
        for (const one of notes) {
            if (picked.length === GUESSES) break;
            if (picked.every(({ drawing }) => Math.abs(drawing - one.drawing) >= APART)) picked.push(one);
        }
        // Au même endroit de la paire d'images que celle de l'animation.
        return picked.map(({ drawing }) => imageAt(b, middleOf(a, image) + (drawing - at) * STEP));
    };
}
