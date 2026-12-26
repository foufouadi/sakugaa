/**
 * Le strict nécessaire pour ranger des images H.264 dans un fichier MP4 : une piste vidéo, sans son.
 * L'index est écrit avant les images, comme l'attendent les réseaux sociaux.
 */
export interface Sample {
    data: Uint8Array;
    /** Moment d'affichage et durée, en microsecondes. */
    time: number;
    duration: number;
    key: boolean;
}

type Bytes = Uint8Array<ArrayBuffer>;

/** Unités de temps par seconde. */
const SCALE = 90_000;
const ticks = (microseconds: number) => Math.round(microseconds * SCALE / 1e6);

function join(parts: Uint8Array[]): Bytes {
    const result = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
    let at = 0;
    for (const part of parts) {
        result.set(part, at);
        at += part.length;
    }
    return result;
}

const numbers = (size: 2 | 4, values: number[]): Bytes => {
    const result = new Uint8Array(values.length * size);
    const view = new DataView(result.buffer);
    values.forEach((value, i) => size === 4 ? view.setUint32(i * 4, value >>> 0) : view.setUint16(i * 2, value));
    return result;
};
const u32 = (...values: number[]) => numbers(4, values);
const u16 = (...values: number[]) => numbers(2, values);
const text = (value: string) => Uint8Array.from(value, char => char.charCodeAt(0));
const zeros = (length: number) => new Uint8Array(length);

const box = (name: string, ...content: Uint8Array[]): Bytes => {
    const body = join(content);
    return join([u32(body.length + 8), text(name), body]);
};
/** Boîte avec version et drapeaux. */
const full = (name: string, flags: number, ...content: Uint8Array[]) => box(name, u32(flags), ...content);

const MATRIX = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);

/** Valeurs qui se suivent, regroupées : [nombre, valeur]. */
function runs(values: number[]): number[] {
    const result: number[] = [];
    for (const value of values) {
        if (result.length && result.at(-1) === value) result[result.length - 2]!++;
        else result.push(1, value);
    }
    return result;
}

/** `description` : les réglages H.264 (avcC) donnés par l'encodeur. Les images sont dans l'ordre de l'encodeur. */
export function writeMp4(samples: Sample[], width: number, height: number, description: Uint8Array): Blob {
    const durations = samples.map(sample => ticks(sample.duration));
    const total = durations.reduce((sum, value) => sum + value, 0);
    // Certains encodeurs rendent les images dans un autre ordre que celui de l'affichage.
    let decode = 0;
    const shifts = samples.map((sample, i) => {
        const shift = ticks(sample.time) - decode;
        decode += durations[i]!;
        return shift;
    });
    const lowest = shifts.reduce((low, shift) => Math.min(low, shift), 0);
    const reordered = shifts.some(shift => Math.abs(shift - shifts[0]!) > 2);
    const keys = samples.flatMap((sample, i) => (sample.key ? [i + 1] : []));
    const size = samples.reduce((sum, sample) => sum + sample.data.length, 0);

    const ftyp = box('ftyp', text('isom'), u32(0x200), text('isomiso2avc1mp41'));
    const moov = (dataStart: number) => {
        const offsets = runs(shifts.map(shift => shift - lowest));
        const stbl = box('stbl',
            full('stsd', 0, u32(1), box('avc1',
                zeros(6), u16(1), zeros(16), u16(width, height), u32(0x480000, 0x480000, 0), u16(1), zeros(32), u16(24, 0xffff),
                box('avcC', description))),
            full('stts', 0, u32(runs(durations).length / 2), u32(...runs(durations))),
            ...(reordered ? [full('ctts', 0, u32(offsets.length / 2), u32(...offsets))] : []),
            full('stss', 0, u32(keys.length, ...keys)),
            // Toutes les images en un seul bloc.
            full('stsc', 0, u32(1, 1, samples.length, 1)),
            full('stsz', 0, u32(0, samples.length, ...samples.map(sample => sample.data.length))),
            full('stco', 0, u32(1, dataStart)),
        );
        const mdia = box('mdia',
            full('mdhd', 0, u32(0, 0, SCALE, total), u16(0x55c4, 0)),
            full('hdlr', 0, u32(0), text('vide'), zeros(12), text('Video\0')),
            box('minf',
                full('vmhd', 1, zeros(8)),
                box('dinf', full('dref', 0, u32(1), full('url ', 1))),
                stbl),
        );
        const tkhd = full('tkhd', 3, u32(0, 0, 1, 0, total), zeros(8), u16(0, 0, 0, 0), MATRIX, u32(width * 0x10000, height * 0x10000));
        const mvhd = full('mvhd', 0, u32(0, 0, SCALE, total, 0x10000), u16(0x100, 0), zeros(8), MATRIX, zeros(24), u32(2));
        return box('moov', mvhd, box('trak', tkhd, mdia));
    };
    // La taille de l'index ne dépend pas de la place des images : un premier passage la donne.
    const dataStart = ftyp.length + moov(0).length + 8;
    return new Blob([ftyp, moov(dataStart), u32(size + 8), text('mdat'), ...samples.map(sample => sample.data as Bytes)], { type: 'video/mp4' });
}
