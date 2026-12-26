import type { FrameReader } from '@/lib/frame-reader';

const WIDTH = 64;
const HEIGHT = 36;
/** Au-delà, on s'arrête : un plan plus long est rare, et il faut lire toutes ses images. */
const MAX_SECONDS = 6;
const GIVE_UP_MS = 8_000;
/** Images lues à la fois, et images à connaître autour d'un changement de plan pour en être sûr. */
const CHUNK = 24;
const MARGIN = 5;
const SUDDEN = 0.3;
const LASTING = 0.4;

const pause = () => new Promise(resolve => setTimeout(resolve, 10));

/** Part de chaque couleur dans l'image, 4 niveaux de rouge, de vert et de bleu : un personnage qui bouge vite garde ses couleurs. */
function describe(context: CanvasRenderingContext2D, image: ImageBitmap): Float32Array {
    context.drawImage(image, 0, 0, WIDTH, HEIGHT);
    const { data } = context.getImageData(0, 0, WIDTH, HEIGHT);
    const colors = new Float32Array(64);
    for (let i = 0; i < data.length; i += 4) colors[(data[i]! >> 6) * 16 + (data[i + 1]! >> 6) * 4 + (data[i + 2]! >> 6)]! += 1 / (WIDTH * HEIGHT);
    return colors;
}

/** Part de l'image dont la couleur change entre deux groupes d'images. */
function change(before: Float32Array[], after: Float32Array[]): number {
    const average = (group: Float32Array[], color: number) => group.reduce((sum, colors) => sum + colors[color]!, 0) / group.length;
    let total = 0;
    for (let color = 0; color < 64; color++) total += Math.abs(average(before, color) - average(after, color));
    return total / 2;
}

/** Changements de plan : les couleurs changent d'un coup, et pour de bon. */
function findCuts(features: Float32Array[]): number[] {
    const cuts = [0, features.length];
    for (let i = 1; i < features.length; i++) {
        if (change([features[i - 1]!], [features[i]!]) < SUDDEN) continue;
        if (change(features.slice(Math.max(0, i - MARGIN), i), features.slice(i, i + MARGIN)) >= LASTING) cuts.push(i);
    }
    return cuts;
}

/** Le plan où se trouve cette image, en secondes ; null si les images n'arrivent pas à temps. */
export async function shotAround(film: FrameReader, order: number): Promise<{ from: number; to: number } | null> {
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return null;
    const reach = Math.round(MAX_SECONDS * film.fps);
    const lowest = Math.max(0, order - reach);
    const highest = Math.min(film.count - 1, order + reach);
    const deadline = Date.now() + GIVE_UP_MS;

    const read = async (first: number, last: number): Promise<Float32Array[] | null> => {
        const features: Float32Array[] = [];
        for (let next = first; next <= last; next++) {
            while (!film.get(next)) {
                if (Date.now() > deadline) return null;
                // L'image affichée reste demandée : sinon le lecteur la redemande, et chacun efface les images de l'autre.
                if (!film.wants(next)) film.want([...Array.from({ length: Math.min(film.ahead, last - next + 1) }, (_, i) => next + i), order]);
                await pause();
            }
            features.push(describe(context, film.get(next)!));
        }
        return features;
    };

    // De proche en proche, jusqu'au premier changement de plan de chaque côté.
    let [first, last] = [order, order];
    let features = await read(order, order);
    if (!features) return null;
    for (;;) {
        const cuts = findCuts(features).map(cut => first + cut);
        // Un changement de plan se juge avec ses voisines : au bord, on ne sait pas encore.
        const before = cuts.filter(cut => cut <= order && cut - first > MARGIN).sort((a, b) => b - a)[0];
        const after = cuts.filter(cut => cut > order && last - cut >= MARGIN).sort((a, b) => a - b)[0];
        const [backDone, frontDone] = [before !== undefined || first === lowest, after !== undefined || last === highest];
        if (backDone && frontDone) {
            const to = after ?? cuts.filter(cut => cut > order).sort((a, b) => a - b)[0]!;
            const from = before ?? cuts.filter(cut => cut <= order).sort((a, b) => b - a)[0]!;
            return { from: film.start(from), to: to < film.count ? film.start(to) : film.duration };
        }
        if (!frontDone) {
            const more = await read(last + 1, Math.min(highest, last + CHUNK));
            if (!more) return null;
            features = [...features, ...more];
            last += more.length;
        }
        if (!backDone) {
            const start = Math.max(lowest, first - CHUNK);
            const more = await read(start, first - 1);
            if (!more) return null;
            features = [...more, ...features];
            first = start;
        }
    }
}

/** Images voisines regardées pour une pose tenue, et ressemblance au-dessus de laquelle c'est la même image. */
const POSE_REACH = 6;
const SAME_IMAGE = 0.985;

function outline(context: CanvasRenderingContext2D, image: ImageBitmap): Float32Array {
    context.drawImage(image, 0, 0, WIDTH, HEIGHT);
    const { data } = context.getImageData(0, 0, WIDTH, HEIGHT);
    const values = new Float32Array(WIDTH * HEIGHT * 3);
    for (let i = 0; i < WIDTH * HEIGHT; i++) for (let c = 0; c < 3; c++) values[i * 3 + c] = data[i * 4 + c]!;
    const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
    const length = Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2, 0)) || 1;
    return values.map(value => (value - mean) / length);
}

/** Une même pose reste souvent 2 ou 3 images de suite : la corriger vaut pour toutes. */
export async function poseAround(film: FrameReader, order: number): Promise<{ from: number; to: number }> {
    let [first, last] = [order, order];
    const context = Object.assign(document.createElement('canvas'), { width: WIDTH, height: HEIGHT }).getContext('2d', { willReadFrequently: true });
    const deadline = Date.now() + GIVE_UP_MS;
    const look = async (at: number) => {
        while (!film.get(at)) {
            if (Date.now() > deadline) return null;
            if (!film.wants(at)) film.want([at, order]);
            await pause();
        }
        return outline(context!, film.get(at)!);
    };
    const here = context && await look(order);
    const same = async (at: number) => {
        const other = at >= 0 && at < film.count ? await look(at) : null;
        return Boolean(here && other && here.reduce((sum, value, i) => sum + value * other[i]!, 0) >= SAME_IMAGE);
    };
    while (order - first < POSE_REACH && await same(first - 1)) first--;
    while (last - order < POSE_REACH && await same(last + 1)) last++;
    return { from: film.start(first), to: last + 1 < film.count ? film.start(last + 1) : film.duration };
}
