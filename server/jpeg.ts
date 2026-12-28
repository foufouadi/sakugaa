/** Images JPEG préparées par le navigateur, et revérifiées ici. */

/** Dimensions d'un vrai JPEG, ou null : une petite image peut sinon en annoncer une gigantesque. */
export function jpegSize(bytes: Uint8Array): { width: number; height: number } | null {
    if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes.at(-2) !== 0xff || bytes.at(-1) !== 0xd9) return null;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let size: { width: number; height: number } | null = null;
    for (let at = 2; at + 9 < bytes.length;) {
        if (bytes[at] !== 0xff) return null;
        const marker = bytes[at + 1]!;
        // Début des données : toutes les dimensions ont été vues.
        if (marker === 0xda) return size;
        // SOF0 à SOF15, sauf les trois codes réservés à autre chose.
        if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
            if (size) return null;
            size = { width: view.getUint16(at + 7), height: view.getUint16(at + 5) };
        }
        const length = view.getUint16(at + 2);
        if (length < 2) return null;
        at += 2 + length;
    }
    return null;
}

/** L'image envoyée, ou null si elle est trop lourde ou d'un autre type. */
export async function readJpeg(request: Request, maxBytes: number): Promise<Uint8Array<ArrayBuffer> | null> {
    if (request.headers.get('content-type') !== 'image/jpeg' || !request.body) return null;
    const bytes = new Uint8Array(maxBytes);
    let size = 0;
    for await (const chunk of request.body as unknown as AsyncIterable<Uint8Array>) {
        if (size + chunk.byteLength > maxBytes) return null;
        bytes.set(chunk, size);
        size += chunk.byteLength;
    }
    return bytes.slice(0, size);
}
