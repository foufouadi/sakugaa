/** À changer quand les réglages d'extraction changent, pour refaire les images. */
const VERSION = 3;
const TIME = /^\d{1,5}(\.\d{1,3})?$/;

/** Adresse d'une image dans le cache, commune au Worker (worker.ts) et aux pages. */
export const frameKey = (file: string, time?: string) =>
    `https://sakugaa.com/api/frame/${file.toLowerCase()}?v=${VERSION}${time ? `&t=${time}` : ''}`;

/** Instant demandé par « ?t= », toujours écrit de la même façon. */
export function frameTime(url: URL): string | undefined {
    const asked = url.searchParams.get('t');
    return asked && TIME.test(asked) ? Number(asked).toFixed(3) : undefined;
}

/** Nom d'une image dans R2, où chaque image n'est extraite qu'une fois pour toutes. */
export const frameStoreKey = (file: string, time?: string) =>
    `v${VERSION}/${file.toLowerCase()}${time ? `@${time}` : ''}.jpg`;

/** Le stockage R2 des images extraites (binding FRAMES), absent tant qu'il n'est pas créé. */
export interface FrameStore {
    /** « range » : seulement cette partie du fichier. */
    get(key: string, options?: { range: { offset: number; length: number } }): Promise<{ body: ReadableStream; arrayBuffer(): Promise<ArrayBuffer> } | null>;
    /** « etag » : empreinte du contenu. */
    put(key: string, value: ArrayBuffer | ArrayBufferView | ReadableStream, options?: { httpMetadata?: { contentType?: string } }): Promise<{ size: number; etag: string }>;
    /** Au plus mille à la fois ; « truncated » dit s'il en reste, à partir de « cursor ». */
    list(options: { prefix: string; cursor?: string }): Promise<{ objects: { key: string; uploaded: Date }[]; truncated: boolean; cursor?: string }>;
    delete(keys: string[]): Promise<void>;
}

const MONTH = 2_592_000;

export const frameResponse = (image: ArrayBuffer) =>
    new Response(image, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': `public, max-age=${MONTH}, immutable` } });
