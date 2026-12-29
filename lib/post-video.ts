/**
 * Vidéo proposée par un visiteur. Son navigateur en refait un MP4 : exactement les mêmes images, sans perte, et rien
 * d'autre. Ni son, ni lieu, ni date, ni nom d'appareil. Le serveur refait le même début de fichier à partir de celui
 * qu'il reçoit, et refuse la vidéo au moindre octet différent.
 */
import { box, boxes, concat, find, indexRegion, readTrack, words, type Box } from './mp4-window';
import { POST_MAX_BYTES, POST_MAX_SECONDS } from './posts';

type Bytes = Uint8Array<ArrayBuffer>;

/** Illisible, pas en H.264 ordinaire, trop longue, trop lourde. */
export type VideoProblem = 'format' | 'codec' | 'long' | 'big';

export interface CleanVideo {
    /** Tout ce qui précède les images dans le nouveau fichier. */
    head: Bytes;
    /** Morceaux du fichier d'origine à mettre à la suite. */
    parts: { start: number; end: number }[];
    /** Poids du nouveau fichier. */
    size: number;
    /** Telles que la vidéo s'affiche. */
    width: number;
    height: number;
    seconds: number;
}

/** Deux minutes à 120 images par seconde. */
const MAX_FRAMES = (POST_MAX_SECONDS + 1) * 120;
/** Les profils H.264 que tous les navigateurs lisent : 8 bits, couleurs ordinaires. */
const PROFILES = [66, 77, 88, 100];
const MAX_SETTINGS = 4_000;
/** Le serveur n'a qu'à lire ce début de fichier : l'index d'une vidéo permise y tient en entier. */
export const HEAD_BYTES = 600_000;
/** Index d'un film entier : inutile d'en lire plus pour dire que la vidéo est trop longue. */
const MAX_INDEX = 100_000_000;

const ONE = 0x10000;
const UPRIGHT = [ONE, 0, 0, 0, ONE, 0, 0, 0, 0x40000000];

const text = (value: string) => new TextEncoder().encode(value);
const shorts = (...values: number[]) => Uint8Array.from(values.flatMap(value => [(value >> 8) & 255, value & 255]));

/** Valeurs qui se suivent, regroupées : nombre, valeur. */
function grouped(values: number[]): number[] {
    const list: number[] = [];
    for (const value of values) {
        if (list.length && list.at(-1) === value) list[list.length - 2]!++;
        else list.push(1, value);
    }
    return list;
}

/** Une vidéo filmée au téléphone est rangée couchée, avec le sens dans lequel la montrer. */
function readMatrix(index: Bytes, header: Box): number[] {
    const view = new DataView(index.buffer, index.byteOffset, index.byteLength);
    const at = header.body + (view.getUint8(header.body) ? 52 : 40);
    const matrix = UPRIGHT.map((_, i) => view.getInt32(at + i * 4));
    const [a = 0, b = 0, u, c = 0, d = 0, v] = matrix;
    const turned = [a, b, c, d].every(value => value === 0 || Math.abs(value) === ONE) && Math.abs(a) === Math.abs(d) && Math.abs(b) === Math.abs(c) && Math.abs(a) + Math.abs(b) === ONE;
    return turned && u === 0 && v === 0 && matrix[8] === UPRIGHT[8] ? matrix : UPRIGHT;
}

/** `index` contient au moins l'index de la vidéo (moov), et `fileSize` est le poids de tout le fichier. */
export function cleanVideo(index: Bytes, fileSize: number): CleanVideo | VideoProblem {
    try {
        return rewrite(index, fileSize);
    } catch {
        // Une taille qui mène hors du fichier.
        return 'format';
    }
}

function rewrite(index: Bytes, fileSize: number): CleanVideo | VideoProblem {
    const found = readTrack(index);
    const [entry, second] = found ? boxes(index, found.stsd.body + 8, found.stsd.end) : [];
    const header = found && find(index, found.track, 'tkhd');
    if (!found || !entry || second || !header) return 'format';
    if (entry.type !== 'avc1') return 'codec';

    const { view, count, durations, shift, size, shownAt, offsets, mediaScale, isKey } = found;
    const extras = boxes(index, entry.body + 78, entry.end);
    const avcC = extras.find(({ type }) => type === 'avcC');
    if (!avcC || avcC.end - avcC.body > MAX_SETTINGS) return 'format';
    if (!PROFILES.includes(index[avcC.body + 1]!)) return 'codec';
    if (count > MAX_FRAMES) return 'long';

    // Une image peut être rangée avant d'autres qui se montrent plus tôt.
    const all = Array.from({ length: count }, (_, i) => i);
    const lowest = Math.min(0, ...all.map(shift));
    const shifts = all.map(i => shift(i) - lowest);
    const first = Math.max(found.origin, Math.min(...all.map(shownAt)));
    const length = Math.max(...all.map(i => shownAt(i) + (durations[i] ?? 0))) - first;
    const decoded = durations.slice(0, count).reduce((sum, value) => sum + value, 0);
    if (!mediaScale || !(length > 0) || Math.max(length, decoded) > 0xffffffff || Math.min(...durations) < 0) return 'format';
    // Un extrait coupé à 30 secondes finit souvent quelques images plus loin.
    if (length / mediaScale > POST_MAX_SECONDS + 0.5) return 'long';

    const parts: CleanVideo['parts'] = [];
    for (const i of all) {
        const [start, end] = [offsets[i]!, offsets[i]! + size(i)];
        if (end > fileSize) return 'format';
        const last = parts.at(-1);
        if (last?.end === start) last.end = end;
        else parts.push({ start, end });
    }
    const weight = parts.reduce((sum, { start, end }) => sum + end - start, 0);

    const [codedWidth, codedHeight] = [view.getUint16(entry.body + 24), view.getUint16(entry.body + 26)];
    if (codedWidth < 64 || codedHeight < 64 || Math.max(codedWidth, codedHeight) > 4096) return 'format';
    const matrix = readMatrix(index, header);
    // Couleurs et forme des points : sans elles, la teinte ou les proportions changeraient.
    const colr = extras.find(({ type, body }) => type === 'colr' && [0x6e636c78, 0x6e636c63].includes(view.getUint32(body)));
    const color = colr && [1, 2, 3].map(i => view.getUint16(colr.body + 2 + i * 2));
    const full = colr && view.getUint32(colr.body) === 0x6e636c78 && view.getUint8(colr.body + 10) > 127 ? 128 : 0;
    const pasp = extras.find(({ type }) => type === 'pasp');
    const [across, down] = pasp ? [view.getUint32(pasp.body), view.getUint32(pasp.body + 4)] : [1, 1];
    const stretched = across !== down && across > 0 && down > 0 && across / down > 0.25 && across / down < 4;
    const shown = [Math.round(codedWidth * (stretched ? across / down : 1)), codedHeight] as const;

    const keys = all.filter(i => !isKey || isKey.has(i)).map(i => i + 1);
    const start = first - lowest;
    const type = box('ftyp', text('isom'), words(512), text('isomiso2avc1mp41'));
    const film = (images: number) => box('moov',
        box('mvhd', words(0, 0, 0, mediaScale, length, ONE, 0x01000000, 0, 0, ...UPRIGHT, 0, 0, 0, 0, 0, 0, 2)),
        box('trak',
            box('tkhd', words(3, 0, 0, 1, 0, length, 0, 0, 0, 0, ...matrix, shown[0] * ONE, shown[1] * ONE)),
            ...(start ? [box('edts', box('elst', words(0, 1, length, start, ONE)))] : []),
            box('mdia',
                box('mdhd', words(0, 0, 0, mediaScale, decoded, 0x55c40000)),
                box('hdlr', words(0, 0), text('vide'), words(0, 0, 0), new Uint8Array(1)),
                box('minf',
                    box('vmhd', words(1, 0, 0)),
                    box('dinf', box('dref', words(0, 1), box('url ', words(1)))),
                    box('stbl',
                        box('stsd', words(0, 1), box('avc1',
                            words(0), shorts(0, 1), words(0, 0, 0, 0), shorts(codedWidth, codedHeight), words(0x480000, 0x480000, 0), shorts(1),
                            new Uint8Array(32), shorts(24, 0xffff),
                            box('avcC', index.slice(avcC.body, avcC.end)),
                            ...(color ? [box('colr', text('nclx'), shorts(...color), Uint8Array.of(full))] : []),
                            ...(stretched ? [box('pasp', words(across, down))] : []))),
                        box('stts', list(grouped(durations.slice(0, count)), 2)),
                        ...(shifts.some(Boolean) ? [box('ctts', list(grouped(shifts), 2))] : []),
                        ...(keys.length < count ? [box('stss', list(keys, 1))] : []),
                        box('stsc', words(0, 1, 1, count, 1)),
                        box('stsz', words(0, 0, count), numbers(all.map(size))),
                        box('stco', words(0, 1, images)))))));
    const before = type.byteLength + film(0).byteLength + 8;
    const total = before + weight;
    if (total > POST_MAX_BYTES) return 'big';
    const [width, height] = matrix[0] ? shown : [shown[1], shown[0]];
    return { head: concat([type, film(before), words(weight + 8), text('mdat')]), parts, size: total, width, height, seconds: length / mediaScale };
}

/** Comme words(), pour des milliers de valeurs. */
function numbers(values: number[]): Bytes {
    const out = new Uint8Array(values.length * 4);
    const view = new DataView(out.buffer);
    values.forEach((value, i) => view.setUint32(i * 4, value));
    return out;
}
/** Table qui commence par son nombre de lignes, faites chacune de `width` valeurs. */
const list = (values: number[], width: number) => concat([words(0, values.length / width), numbers(values)]);

/** La vidéo à envoyer, refaite à partir du fichier choisi. Seul son index est lu : même un gros fichier va vite. */
export async function prepareVideo(file: Blob): Promise<(CleanVideo & { video: Blob }) | VideoProblem> {
    const read = async (start: number, end: number) => new Uint8Array(await file.slice(start, end).arrayBuffer());
    try {
        const region = indexRegion(await read(0, 65_536), file.size);
        if (!region || region.end - region.start > MAX_INDEX) return 'format';
        const clean = cleanVideo(await read(region.start, region.end), file.size);
        if (typeof clean === 'string') return clean;
        return { ...clean, video: new Blob([clean.head, ...clean.parts.map(({ start, end }) => file.slice(start, end))], { type: 'video/mp4' }) };
    } catch {
        // Fichier déplacé ou effacé entre-temps.
        return 'format';
    }
}

/** Côté serveur : `head` est le début du fichier reçu. Null s'il n'est pas exactement ce que prepareVideo aurait fait. */
export function checkVideo(head: Bytes, size: number): CleanVideo | null {
    const clean = cleanVideo(head, size);
    if (typeof clean === 'string' || clean.size !== size || clean.parts.length !== 1 || clean.parts[0]!.start !== clean.head.byteLength) return null;
    return clean.head.every((byte, i) => byte === head[i]) ? clean : null;
}
