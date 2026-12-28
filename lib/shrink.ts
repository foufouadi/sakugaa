/** Petites versions en gris des images lues, faites à côté de la page (voir lib/edges-pool.ts) : la réduction prend presque autant de temps que le décodage. */
import { W, type Gray } from '@/lib/framing';
import { FINE } from '@/lib/poses';

type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

function contextOf(width: number, height: number): Context {
    const canvas = typeof document === 'undefined' ? new OffscreenCanvas(width, height) : document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { willReadFrequently: true }) as Context | null;
    if (!context) throw new Error('Canvas indisponible');
    context.imageSmoothingQuality = 'high';
    return context;
}

let skips: boolean | undefined;
/** Pour réduire d'un coup, Firefox saute des pixels : une colonne blanche sur huit disparaît, au lieu de donner du gris. */
function skipsPixels(): boolean {
    if (skips !== undefined) return skips;
    const [lines, small] = [contextOf(64, 8), contextOf(8, 1)];
    lines.fillStyle = '#fff';
    for (let x = 0; x < 64; x += 8) lines.fillRect(x, 0, 1, 8);
    small.drawImage(lines.canvas, 0, 0, 8, 1);
    return skips = small.getImageData(4, 0, 1, 1).data[0] === 0;
}

/**
 * Tailles de plus en plus petites par où passer pour ne sauter aucun pixel : les traits fins des dessins s'y perdraient, et la recherche se
 * tromperait d'une image. Les mêmes que Chrome, pour que tous les navigateurs trouvent les mêmes dessins.
 */
function halvesOf(fullWidth: number, fullHeight: number, width: number, height: number): Context[] {
    const halves: Context[] = [];
    if (!skipsPixels()) return halves;
    for (let [w, h] = [fullWidth, fullHeight]; ;) {
        [w, h] = [Math.ceil(w / 2), Math.ceil(h / 2)];
        if (w < width || h < height) return halves;
        halves.push(contextOf(w, h));
    }
}

/** Réduit une image à une petite version en gris, dans son propre format. */
export function createShrinker(fullWidth: number, fullHeight: number, scale = 1) {
    const width = W * scale;
    const height = scale * Math.max(8, Math.min(2 * W, Math.round((W * fullHeight) / fullWidth)));
    const context = contextOf(width, height);
    let halves: Context[] | undefined;

    return (picture: CanvasImageSource): Gray => {
        // Une vidéo aux pixels pas tout à fait carrés n'a pas la taille à laquelle on la montre.
        const own = 'visibleRect' in picture ? picture.visibleRect : null;
        halves ??= halvesOf(own?.width ?? fullWidth, own?.height ?? fullHeight, width, height);
        let source = picture;
        for (const half of halves) {
            half.drawImage(source, 0, 0, half.canvas.width, half.canvas.height);
            source = half.canvas;
        }
        context.drawImage(source, 0, 0, width, height);
        const { data } = context.getImageData(0, 0, width, height);
        const gray = new Float32Array(width * height);
        for (let i = 0; i < gray.length; i++) gray[i] = (data[4 * i]! * 0.3 + data[4 * i + 1]! * 0.59 + data[4 * i + 2]! * 0.11) / 255;
        return { data: gray, width, height };
    };
}

/** Avec une boucle : pour chaque image lue, Uint8Array.from et sa fonction prendraient presque autant de temps que le décodage. */
function toBytes({ data, width, height }: Gray): Gray {
    const bytes = new Uint8Array(data.length);
    for (let i = 0; i < data.length; i++) bytes[i] = Math.round(data[i]! * 255);
    return { data: bytes, width, height };
}

/** Version deux fois plus petite, pour la première recherche. */
function halve({ data, width, height }: Gray): Gray {
    const half = new Float32Array((width * height) / 4);
    for (let y = 0, at = 0; y < height; y += 2) {
        for (let x = 0; x < width; x += 2, at++) {
            const i = y * width + x;
            half[at] = (data[i]! + data[i + 1]! + data[i + width]! + data[i + width + 1]!) / 4;
        }
    }
    return { data: half, width: width / 2, height: height / 2 };
}

/** Une image de vidéo ; « width » et « height » : taille de la première, pour que toutes aient le même format. */
export interface ShrinkJob { kind: 'shrink'; frame: VideoFrame; width: number; height: number }
export interface Shrunk {
    /** Fine, pour trouver le dessin exact. */
    fine: Gray;
    /** Deux fois plus petite, pour la première recherche. */
    small: Gray;
}

/** Une vidéo de chaque format à la fois suffit : on en lit deux. */
const MAX_SHRINKERS = 4;
const shrinkers = new Map<string, ReturnType<typeof createShrinker>>();

export function shrinkFrame({ frame, width, height }: ShrinkJob): Shrunk {
    try {
        const key = `${width}x${height}`;
        let shrink = shrinkers.get(key);
        if (!shrink) {
            if (shrinkers.size >= MAX_SHRINKERS) shrinkers.clear();
            shrinkers.set(key, shrink = createShrinker(width, height, FINE.width / W));
        }
        const picture = shrink(frame);
        return { fine: toBytes(picture), small: halve(picture) };
    } finally {
        frame.close();
    }
}
