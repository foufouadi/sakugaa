/**
 * Le strict nécessaire pour ranger des images VP8 dans un fichier WebM, sans son. Sert quand le
 * navigateur ne sait pas fabriquer de H.264 (Firefox sous Linux) : VP8 y est bien plus rapide que VP9.
 */
import type { Sample } from '@/lib/mp4-write';

type Bytes = Uint8Array<ArrayBuffer>;

function join(parts: Uint8Array[]): Bytes {
    const result = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
    let at = 0;
    for (const part of parts) {
        result.set(part, at);
        at += part.length;
    }
    return result;
}

/** Entier en gros-boutiste sur `length` octets. */
function bytes(value: number, length: number): Bytes {
    const result = new Uint8Array(length);
    for (let i = length - 1; i >= 0; i--, value = Math.floor(value / 256)) result[i] = value % 256;
    return result;
}
const size = (value: number) => Math.max(1, Math.ceil(Math.log2(value + 1) / 8));

/** Élément : son numéro, sa longueur sur huit octets, son contenu. */
const element = (id: number, ...content: Uint8Array[]): Bytes => {
    const body = join(content);
    return join([bytes(id, size(id)), Uint8Array.of(1), bytes(body.length, 7), body]);
};
const number = (id: number, value: number) => element(id, bytes(value, size(value)));
const text = (id: number, value: string) => element(id, Uint8Array.from(value, char => char.charCodeAt(0)));
const decimal = (id: number, value: number) => {
    const content = new Uint8Array(8);
    new DataView(content.buffer).setFloat64(0, value);
    return element(id, content);
};

export function writeWebm(samples: Sample[], width: number, height: number): Blob {
    const ms = (microseconds: number) => Math.round(microseconds / 1000);
    const last = samples.at(-1)!;
    const header = element(0x1a45dfa3, number(0x4286, 1), number(0x42f7, 1), number(0x42f2, 4), number(0x42f3, 8), text(0x4282, 'webm'), number(0x4287, 2), number(0x4285, 2));
    const info = element(0x1549a966, number(0x2ad7b1, 1_000_000), decimal(0x4489, ms(last.time + last.duration)), text(0x4d80, 'sakugaa'), text(0x5741, 'sakugaa'));
    const tracks = element(0x1654ae6b, element(0xae,
        number(0xd7, 1), number(0x73c5, 1), number(0x83, 1), text(0x86, 'V_VP8'),
        element(0xe0, number(0xb0, width), number(0xba, height))));
    // Un groupe d'images par image complète : les moments à l'intérieur tiennent sur deux octets.
    const groups: Sample[][] = [];
    for (const sample of samples) {
        if (sample.key || !groups.length) groups.push([]);
        groups.at(-1)!.push(sample);
    }
    const clusters = groups.map(group => {
        const start = ms(group[0]!.time);
        return element(0x1f43b675, number(0xe7, start), ...group.map(sample =>
            element(0xa3, Uint8Array.of(0x81), bytes(ms(sample.time) - start, 2), Uint8Array.of(sample.key ? 0x80 : 0), sample.data)));
    });
    return new Blob([header, element(0x18538067, info, tracks, ...clusters)], { type: 'video/webm' });
}
