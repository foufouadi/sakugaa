/**
 * La comparaison en une vidéo à partager : les dessins en haut, l'animation terminée en dessous,
 * et le nom du site sur l'image. Tout se fait sur l'appareil du visiteur, à partir des images déjà téléchargées.
 */
import type { FrameReader } from '@/lib/frame-reader';
import { writeMp4, type Sample } from '@/lib/mp4-write';
import { placeFor, type Piece } from '@/lib/pieces';
import { writeWebm } from '@/lib/webm-write';

const WIDTH = 1080;
const HALF = 608;
const HEIGHT = HALF * 2;
/** Au-delà, la vidéo serait trop longue à fabriquer et à envoyer. */
const MAX_SECONDS = 60;
const BITRATE = 7_000_000;
const PATIENCE_MS = 15_000;

/** H.264 d'abord, lu partout. VP8 sinon : rapide, mais certaines applications le refusent. */
const CODECS = ['avc1.640028', 'avc1.4d0028', 'avc1.42e028', 'vp8'];

/** Fabrique une image pour de vrai : Firefox sous Linux annonce H.264 et échoue ensuite. */
async function works(config: VideoEncoderConfig): Promise<boolean> {
    if (!(await VideoEncoder.isConfigSupported(config).catch(() => null))?.supported) return false;
    let chunks = 0;
    const encoder = new VideoEncoder({ output: () => { chunks++; }, error: () => undefined });
    try {
        encoder.configure(config);
        const canvas = document.createElement('canvas');
        canvas.width = config.width;
        canvas.height = config.height;
        canvas.getContext('2d')!.fillRect(0, 0, 1, 1);
        const frame = new VideoFrame(canvas, { timestamp: 0 });
        encoder.encode(frame, { keyFrame: true });
        frame.close();
        await encoder.flush();
        return chunks > 0;
    } catch {
        return false;
    } finally {
        if (encoder.state !== 'closed') encoder.close();
    }
}

let settings: Promise<VideoEncoderConfig | null> | undefined;

async function findSettings(): Promise<VideoEncoderConfig | null> {
    if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') return null;
    for (const codec of CODECS) {
        // VP8 est fabriqué par le processeur : en mode rapide, sinon il faut bien plus longtemps.
        const config: VideoEncoderConfig = codec === 'vp8'
            ? { codec, width: WIDTH, height: HEIGHT, bitrate: BITRATE, latencyMode: 'realtime' }
            : { codec, width: WIDTH, height: HEIGHT, bitrate: BITRATE, avc: { format: 'avc' } };
        if (await works(config)) return config;
    }
    return null;
}

export const videoSettings = () => settings ??= findSettings();

interface Options {
    finished: FrameReader;
    drawings: FrameReader;
    pieces: Piece[];
    signal: AbortSignal;
    onProgress: (done: number) => void;
}

async function imagesAt(finished: FrameReader, drawings: FrameReader, order: number, other: number, ask: () => void, signal: AbortSignal) {
    const limit = Date.now() + PATIENCE_MS;
    ask();
    for (;;) {
        signal.throwIfAborted();
        const [image, drawing] = [finished.get(order), drawings.get(other)];
        if (image && drawing) return [image, drawing] as const;
        if (Date.now() > limit) throw new Error('Images indisponibles');
        // Un lecteur qui n'a pas encore montré son image a pu la demander entre-temps.
        if (!finished.wants(order) || !drawings.wants(other)) ask();
        await new Promise(resolve => setTimeout(resolve, 8));
    }
}

/** Le nom posé sur l'animation elle-même : il est difficile de le retirer en recadrant. */
function watermark(context: CanvasRenderingContext2D, image: ImageBitmap, top: number, font: string) {
    const scale = Math.min(WIDTH / image.width, HALF / image.height);
    const [width, height] = [image.width * scale, image.height * scale];
    context.font = `700 34px ${font}`;
    context.textAlign = 'right';
    context.fillStyle = 'rgba(255, 255, 255, 0.75)';
    context.shadowColor = 'rgba(0, 0, 0, 0.6)';
    context.shadowBlur = 8;
    context.fillText('sakugaa.com', (WIDTH + width) / 2 - 28, top + (HALF + height) / 2 - 36);
    context.shadowColor = 'transparent';
}

/** L'image entière dans sa moitié, sans la déformer. */
function place(context: CanvasRenderingContext2D, image: ImageBitmap, top: number) {
    const scale = Math.min(WIDTH / image.width, HALF / image.height);
    const [width, height] = [image.width * scale, image.height * scale];
    context.drawImage(image, (WIDTH - width) / 2, top + (HALF - height) / 2, width, height);
}

function label(context: CanvasRenderingContext2D, value: string, top: number, font: string) {
    context.font = `600 28px ${font}`;
    const width = context.measureText(value).width + 32;
    context.fillStyle = 'rgba(0, 0, 0, 0.65)';
    context.beginPath();
    context.roundRect(20, top + 20, width, 48, 24);
    context.fill();
    context.fillStyle = '#fff';
    context.textAlign = 'left';
    context.fillText(value, 36, top + 45);
}

export async function makeCompareVideo({ finished, drawings, pieces, signal, onProgress }: Options): Promise<Blob> {
    const config = await videoSettings();
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d', { alpha: false });
    if (!config || !context) throw new Error('Fabrication impossible sur ce navigateur');
    canvas.width = config.width;
    canvas.height = config.height;
    // Tout est dessiné comme pour la grande taille.
    context.scale(config.width / WIDTH, config.height / HEIGHT);
    const font = getComputedStyle(document.body).fontFamily;

    // Seulement le passage que les deux vidéos ont en commun.
    const start = Math.max(0, pieces[0]!.from, -pieces[0]!.offset);
    const end = Math.min(pieces.at(-1)!.to, start + MAX_SECONDS);
    const frames: { order: number; other: number; held: boolean }[] = [];
    for (let order = finished.at(start + 0.001); order < finished.count; order++) {
        const time = finished.middle(order);
        if (time < start) continue;
        if (time >= end) break;
        const spot = placeFor(pieces, time);
        if (spot.time < 0 || spot.time >= drawings.duration) continue;
        frames.push({ order, other: drawings.at(spot.time), held: spot.held });
    }
    if (!frames.length) throw new Error('Aucun passage commun');

    const samples: Sample[] = [];
    // L'encodeur ne rend pas toujours la durée de chaque image.
    const durations = new Map<number, number>();
    let description: Uint8Array | undefined;
    let failure: Error | undefined;
    const encoder = new VideoEncoder({
        output: (chunk, metadata) => {
            const extra = metadata?.decoderConfig?.description;
            if (extra) description = new Uint8Array(ArrayBuffer.isView(extra) ? extra.buffer.slice(extra.byteOffset, extra.byteOffset + extra.byteLength) : extra.slice(0));
            const data = new Uint8Array(chunk.byteLength);
            chunk.copyTo(data);
            samples.push({ data, time: chunk.timestamp, duration: durations.get(chunk.timestamp) ?? 0, key: chunk.type === 'key' });
        },
        error: error => { failure = error; },
    });

    try {
        encoder.configure(config);
        let time = 0;
        for (const [index, { order, other, held }] of frames.entries()) {
            const next = frames.slice(index, index + finished.ahead);
            const [image, drawing] = await imagesAt(finished, drawings, order, other, () => {
                finished.want(next.map(frame => frame.order));
                drawings.want([...new Set(next.map(frame => frame.other))].slice(0, drawings.ahead));
            }, signal);

            context.fillStyle = '#000';
            context.fillRect(0, 0, WIDTH, HEIGHT);
            place(context, drawing, 0);
            if (held) {
                // Rien de dessiné pour ce moment : le dernier dessin reste, sans couleurs.
                context.globalCompositeOperation = 'saturation';
                context.fillStyle = '#808080';
                context.fillRect(0, 0, WIDTH, HALF);
                context.globalCompositeOperation = 'source-over';
            }
            place(context, image, HALF);
            context.textBaseline = 'middle';
            label(context, held ? 'No drawing for this part' : 'Drawings', 0, font);
            label(context, 'Final cut', HALF, font);
            watermark(context, image, HALF, font);

            const duration = Math.round((finished.start(order + 1 < finished.count ? order + 1 : order) - finished.start(order) || 1 / finished.fps) * 1e6);
            durations.set(time, duration);
            const frame = new VideoFrame(canvas, { timestamp: time, duration });
            encoder.encode(frame, { keyFrame: index % 48 === 0 });
            frame.close();
            time += duration;

            while (encoder.encodeQueueSize > 6 && !failure) await new Promise(resolve => setTimeout(resolve, 8));
            if (failure) throw failure;
            if (index % 6 === 0) onProgress(index / frames.length);
        }
        await encoder.flush();
    } finally {
        if (encoder.state !== 'closed') encoder.close();
    }
    const avc = config.codec.startsWith('avc');
    if (failure || !samples.length || (avc && !description)) throw failure ?? new Error('Vidéo vide');
    onProgress(1);
    return avc ? writeMp4(samples, WIDTH, HEIGHT, description!) : writeWebm(samples, config.width, config.height);
}
