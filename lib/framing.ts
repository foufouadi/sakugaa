/** Petites images en gris, et façons de cadrer un dessin pour le comparer à l'animation. */
export const W = 96;
export const H = 54;
/** Taille de la petite image préparée. */
export interface Grid { width: number; height: number }
const COARSE: Grid = { width: W, height: H };

/** Image entière, sans bandes noires. */
export interface Gray {
    /** De 0 à 1, ou de 0 à 255 pour les images fines, qui prennent ainsi quatre fois moins de place. */
    data: Float32Array | Uint8Array;
    width: number;
    height: number;
}

export interface Rect { x: number; y: number; width: number; height: number }

/**
 * « whole » : l'image entière, dont on coupe les bords. « crop » : une partie de la feuille au format
 * de l'animation, car les dessins sont souvent sur une feuille plus haute que l'écran.
 */
export interface Framing {
    kind: 'whole' | 'crop';
    /** Part gardée. */
    zoom: number;
    /** Décalage du centre, en part de l'image. */
    dx: number;
    dy: number;
}

/** Place d'une image de ce format au milieu de la grille. */
export function fitRect(ratio: number, { width: W, height: H } = COARSE): Rect {
    const width = Math.min(W, H * ratio);
    const height = width / ratio;
    return { x: (W - width) / 2, y: (H - height) / 2, width, height };
}

/** Dessine la partie « from » de l'image dans la partie « to » de la grille ; le reste est noir. */
function draw({ data, width, height }: Gray, from: Rect, to: Rect, { width: W, height: H } = COARSE): Float32Array {
    const output = new Float32Array(W * H);
    const unit = data instanceof Uint8Array ? 1 / 255 : 1;
    /** Les deux points de l'image les plus proches de chaque point de la grille, et la part du second. */
    const along = (count: number, start: number, length: number, first: number, size: number, last: number) => {
        const spots: { at: number; low: number; high: number; part: number }[] = [];
        for (let at = 0; at < count; at++) {
            const share = (at + 0.5 - start) / length;
            if (share < 0 || share > 1) continue;
            const place = Math.min(last, Math.max(0, first + share * size - 0.5));
            const low = Math.floor(place);
            spots.push({ at, low, high: Math.min(last, low + 1), part: place - low });
        }
        return spots;
    };
    const columns = along(W, to.x, to.width, from.x, from.width, width - 1);
    for (const { at: y, low: top, high: bottom, part } of along(H, to.y, to.height, from.y, from.height, height - 1)) {
        for (const { at: x, low: left, high: right, part: side } of columns) {
            const above = data[top * width + left]! * (1 - side) + data[top * width + right]! * side;
            const below = data[bottom * width + left]! * (1 - side) + data[bottom * width + right]! * side;
            output[y * W + x] = (above * (1 - part) + below * part) * unit;
        }
    }
    return output;
}

/** L'image entière, étirée à cette place. */
export const stretch = (image: Gray, to: Rect) => draw(image, { x: 0, y: 0, width: image.width, height: image.height }, to);

function zoomIn(image: Float32Array, zoom: number, { width: W, height: H } = COARSE): Float32Array {
    if (zoom === 1) return image;
    const output = new Float32Array(W * H);
    for (let y = 0; y < H; y++) {
        const fromY = Math.floor((H * (1 - zoom)) / 2 + (y + 0.5) * zoom);
        for (let x = 0; x < W; x++) output[y * W + x] = image[fromY * W + Math.floor((W * (1 - zoom)) / 2 + (x + 0.5) * zoom)]!;
    }
    return output;
}

export const ratioOf = (image: Gray) => image.width / image.height;

/** L'image cadrée, prête à comparer à une animation de format « ratio ». */
export function frameImage(image: Gray, { kind, zoom, dx, dy }: Framing, ratio: number, grid = COARSE): Float32Array {
    const { width, height } = image;
    if (kind === 'whole') return zoomIn(draw(image, { x: 0, y: 0, width, height }, fitRect(width / height, grid), grid), zoom, grid);
    const cropWidth = width * zoom;
    const cropHeight = cropWidth / ratio;
    return draw(image, { x: width * (0.5 + dx) - cropWidth / 2, y: height * (0.5 + dy) - cropHeight / 2, width: cropWidth, height: cropHeight }, fitRect(ratio, grid), grid);
}

const whole = (zoom: number): Framing => ({ kind: 'whole', zoom, dx: 0, dy: 0 });
const crop = (zoom: number): Framing => ({ kind: 'crop', zoom, dx: 0, dy: 0 });
const SAME_FORMAT = 0.05;

/** Cadrages à essayer, du plus probable au moins probable. */
export function likelyFramings(drawings: number, animation: number): Framing[] {
    if (Math.abs(drawings / animation - 1) < SAME_FORMAT) return [1, 0.92, 0.85, 0.78, 0.7, 0.63].map(whole);
    return [...[1, 0.92, 0.85, 0.78].map(crop), ...[1, 0.85, 0.7].map(whole)];
}

/** Feuille partagée en deux ou en quatre cases, qui montrent chacune la même scène à une étape différente : les places d'une case. */
export function panelFramings(sheet: number, animation: number): Framing[] {
    const zoom = 0.5;
    // Cases collées au milieu de la feuille, avec des bandes noires autour, ou réparties sur toute la hauteur.
    const beside = zoom * sheet / animation / 2;
    const heights = [...new Set([0, beside, -beside, 0.25, -0.25])];
    return [-0.25, 0.25].flatMap(dx => heights.map((dy): Framing => ({ kind: 'crop', zoom, dx, dy })));
}

export interface Fit { framing: Framing; value: number }

/** Cherche le cadrage exact, un réglage après l'autre. */
export function bestFraming(score: (framing: Framing) => number): Fit {
    let best: Fit = { framing: crop(1), value: -Infinity };
    const tryAll = (options: Framing[]) => {
        for (const framing of options) {
            const value = score(framing);
            if (value > best.value) best = { framing, value };
        }
    };
    const around = (name: 'zoom' | 'dx' | 'dy', steps: number[]) => tryAll(steps.map(step => ({ ...best.framing, [name]: best.framing[name] + step })));
    tryAll([0.6, 0.67, 0.74, 0.8, 0.86, 0.92, 1, 1.08].map(crop));
    around('dy', [-0.12, -0.08, -0.04, 0.04, 0.08, 0.12]);
    around('dx', [-0.08, -0.04, 0.04, 0.08]);
    around('zoom', [-0.04, 0.04]);
    around('dy', [-0.02, 0.02]);
    around('dx', [-0.02, 0.02]);
    return best;
}
