/** Contours d'une petite image, par case et par direction : ce qui reste du dessin quand les couleurs et les ombres changent. */
import type { Grid } from '@/lib/framing';

/** Côté d'une case, en points. */
export const CELL = 4;
/** Trait vertical, penché d'un côté, horizontal, penché de l'autre. */
export const ANGLES = 4;

interface Shape extends Grid {
    /** Milieu de la première case. */
    first: number;
    /** Rayon regardé autour du milieu d'une case, et autour d'un trait pour savoir s'il ressort. */
    reach: number;
    around: number;
}

/** Part d'un angle dans un huitième de tour, d'après sa pente : l'arc tangente, au cent-millième près, sans Math.atan2 qui est lent. */
function tiltOf(slope: number): number {
    const square = slope * slope;
    return slope * (1.2730689 + square * (-0.4205504 + square * (0.2293627 + square * (-0.1083947 + square * 0.026528))));
}

/** Prépare le calcul pour des images de cette taille. Les quatre directions d'une case se suivent dans le résultat. */
export function contoursFor({ width, height, first, reach, around }: Shape) {
    const cols = Math.ceil((width - first) / CELL);
    const rows = Math.ceil((height - first) / CELL);
    const span = 2 * reach + 1;
    // Réutilisés d'une image à l'autre : en recréer à chaque fois coûte cher.
    const strength = new Float32Array(width * height);
    const tilt = new Float32Array(width * height);
    /** Les deux directions les plus proches d'un trait : droite (0 ou 2), et penchée (1 ou 3). */
    const straight = new Uint8Array(width * height);
    const leaning = new Uint8Array(width * height);
    const halfway = new Float32Array(width * height);
    const nearby = new Float32Array(width * height);
    const totals = new Float64Array(width);
    const line = new Float32Array(width * ANGLES);
    const sums = new Float64Array((width + 2 * reach + 1) * ANGLES);
    const lines = new Float32Array(height * cols * ANGLES);

    const readStrokes = (image: Float32Array) => {
        for (let y = 0; y < height; y++) {
            const from = y * width;
            const end = from + width - 1;
            const next = y > 0 && y < height - 1 ? width : 0;
            for (let i = from; i <= end; i++) {
                const dx = i > from && i < end ? image[i + 1]! - image[i - 1]! : 0;
                const dy = image[i + next]! - image[i - next]!;
                const wide = Math.abs(dx);
                const tall = Math.abs(dy);
                strength[i] = Math.sqrt(dx * dx + dy * dy);
                tilt[i] = tiltOf(Math.min(wide, tall) / (Math.max(wide, tall) + 1e-12));
                straight[i] = Number(tall > wide) * 2;
                leaning[i] = Number(dx * dy < 0) * 2 + 1;
            }
        }
    };

    /** Force moyenne autour de chaque point, sur un carré ; les bords sont prolongés. */
    const lookAround = () => {
        const size = 2 * around + 1;
        for (let start = 0; start < width * height; start += width) {
            const end = start + width - 1;
            let sum = 0;
            for (let i = -around; i <= around; i++) sum += strength[Math.min(end, start + Math.max(0, i))]!;
            for (let at = start; at <= end; at++) {
                halfway[at] = sum / size;
                sum += strength[Math.min(end, at + around + 1)]! - strength[Math.max(start, at - around)]!;
            }
        }
        totals.fill(0);
        for (let i = -around; i <= around; i++) {
            const row = Math.min(height - 1, Math.max(0, i)) * width;
            for (let x = 0; x < width; x++) totals[x] = totals[x]! + halfway[row + x]!;
        }
        for (let y = 0; y < height; y++) {
            const entering = Math.min(height - 1, y + around + 1) * width;
            const leaving = Math.max(0, y - around) * width;
            for (let x = 0; x < width; x++) {
                nearby[y * width + x] = totals[x]! / size;
                totals[x] = totals[x]! + halfway[entering + x]! - halfway[leaving + x]!;
            }
        }
    };

    /** Range les traits d'une ligne par case. Un trait compte pour ses deux directions, selon son angle. */
    const gather = (y: number, floor: number) => {
        line.fill(0);
        for (let x = 0, i = y * width; x < width; x++, i++) {
            const force = strength[i]! / (nearby[i]! + floor);
            const lean = force * tilt[i]!;
            line[x * ANGLES + straight[i]!] = force - lean;
            line[x * ANGLES + leaning[i]!] = lean;
        }
        // Sommes depuis le début de la ligne, bords prolongés : une case est la différence de deux d'entre elles.
        let [s0, s1, s2, s3] = [0, 0, 0, 0];
        for (let x = -reach, at = ANGLES; x < width + reach; x++, at += ANGLES) {
            const from = Math.min(width - 1, Math.max(0, x)) * ANGLES;
            sums[at] = s0 += line[from]!;
            sums[at + 1] = s1 += line[from + 1]!;
            sums[at + 2] = s2 += line[from + 2]!;
            sums[at + 3] = s3 += line[from + 3]!;
        }
        for (let col = 0; col < cols; col++) {
            const start = (first + col * CELL) * ANGLES;
            const at = (y * cols + col) * ANGLES;
            for (let k = 0; k < ANGLES; k++) lines[at + k] = sums[start + span * ANGLES + k]! - sums[start + k]!;
        }
    };

    /** « floor » : force au-dessous de laquelle un trait ne compte presque pas. */
    return (image: Float32Array, floor: number): Float32Array => {
        readStrokes(image);
        lookAround();
        for (let y = 0; y < height; y++) gather(y, floor);
        const length = cols * ANGLES;
        const result = new Float32Array(rows * length);
        for (let row = 0; row < rows; row++) {
            const to = row * length;
            for (let y = first + row * CELL - reach; y <= first + row * CELL + reach; y++) {
                const from = Math.min(height - 1, Math.max(0, y)) * length;
                for (let i = 0; i < length; i++) result[to + i] = result[to + i]! + lines[from + i]!;
            }
        }
        // Les arrondis peuvent passer juste sous zéro.
        for (let i = 0; i < result.length; i++) result[i] = Math.sqrt(Math.max(0, result[i]!)) / span;
        return result;
    };
}
