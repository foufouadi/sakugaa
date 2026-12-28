import type { Gray } from '@/lib/framing';

/** Met une image lue par la recherche dans ce canevas, à sa taille. */
export function paintGray(canvas: HTMLCanvasElement, { data, width, height }: Gray) {
    const scale = data instanceof Uint8Array ? 1 : 255;
    const pixels = new ImageData(width, height);
    for (let at = 0; at < data.length; at++) {
        pixels.data.fill(data[at]! * scale, at * 4, at * 4 + 3);
        pixels.data[at * 4 + 3] = 255;
    }
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d')?.putImageData(pixels, 0, 0);
}
