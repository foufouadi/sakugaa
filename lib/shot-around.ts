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
