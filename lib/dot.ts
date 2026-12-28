/**
 * Somme des produits de deux rectangles de nombres : comparer deux images, c'est ça, des millions de fois. Un tout petit programme
 * WebAssembly en calcule seize d'un coup, dix fois plus vite. Son code source est dans lib/dot.wat.
 */
const CODE = 'AGFzbQEAAAABCgFgBX9/f39/AX0DAgEABQMBAAEHEAIGbWVtb3J5AgADZG90AAAKhgIBgwICBHsCfwNAIAAgAmohCSAJQcAAayEKAkADQCAAIApLDQEgBSAA/QAEACAB/QAEAP3mAf3kASEFIAYgAP0ABBAgAf0ABBD95gH95AEhBiAHIAD9AAQgIAH9AAQg/eYB/eQBIQcgCCAA/QAEMCAB/QAEMP3mAf3kASEIIABBwABqIQAgAUHAAGohAQwACwsCQANAIAAgCU8NASAFIAD9AAQAIAH9AAQA/eYB/eQBIQUgAEEQaiEAIAFBEGohAQwACwsgACAEaiEAIAEgBGohASADQQFrIgMNAAsgBSAG/eQBIAcgCP3kAf3kASEFIAX9HwAgBf0fAZIgBf0fAiAF/R8DkpIL';
const PAGE = 65_536;

export interface Products {
    /** Range ces suites l'une après l'autre, à la place des précédentes, et rend le début de chacune. */
    load: (lists: Float32Array[]) => number[];
    /** Deux rectangles, d'après leur premier nombre : largeur multiple de quatre, et nombres à sauter d'une ligne à l'autre. */
    dot: (a: number, b: number, width: number, height: number, skip: number) => number;
}

const place = (lists: Float32Array[], tableOf: (length: number) => Float32Array): number[] => {
    const table = tableOf(lists.reduce((sum, { length }) => sum + length, 0));
    let end = 0;
    return lists.map(list => {
        table.set(list, end);
        end += list.length;
        return end - list.length;
    });
};

function fast(): Products {
    const { memory, dot } = new WebAssembly.Instance(new WebAssembly.Module(Uint8Array.from(atob(CODE), letter => letter.charCodeAt(0)))).exports as { memory: WebAssembly.Memory; dot: Products['dot'] };
    return {
        load: lists => place(lists, length => {
            const missing = length * 4 - memory.buffer.byteLength;
            if (missing > 0) memory.grow(Math.ceil(missing / PAGE));
            return new Float32Array(memory.buffer);
        }),
        dot: (a, b, width, height, skip) => dot(a * 4, b * 4, width * 4, height, skip * 4),
    };
}

function plain(): Products {
    let table = new Float32Array(0);
    return {
        load: lists => place(lists, length => (table.length < length ? (table = new Float32Array(length)) : table)),
        dot: (a, b, width, height, skip) => {
            let [s0, s1, s2, s3] = [0, 0, 0, 0];
            for (let row = 0; row < height; row++) {
                const [i, j] = [a + row * (width + skip), b + row * (width + skip)];
                for (let k = 0; k < width; k += 4) {
                    s0 += table[i + k]! * table[j + k]!;
                    s1 += table[i + k + 1]! * table[j + k + 1]!;
                    s2 += table[i + k + 2]! * table[j + k + 2]!;
                    s3 += table[i + k + 3]! * table[j + k + 3]!;
                }
            }
            return s0 + s1 + s2 + s3;
        },
    };
}

let known: Products | undefined;
/** Le programme rapide à côté de la page, là où se fait le gros du calcul ; dans la page, ses règles de sécurité l'interdisent. */
export function products(): Products {
    if (known) return known;
    try {
        known = typeof document === 'undefined' ? fast() : plain();
    } catch {
        known = plain();
    }
    return known;
}
