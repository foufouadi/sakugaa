/**
 * Calage de deux vidéos, passage par passage : les dessins n'ont pas toujours tous les plans
 * de l'animation, ni exactement le même rythme.
 */
export interface Piece {
    /** Passage de la première vidéo, en secondes. */
    from: number;
    to: number;
    /** Avance de la deuxième vidéo sur la première pendant ce passage, en secondes. */
    offset: number;
    /** Vitesse de la deuxième pendant ce passage, 1 si absente : un dessin peut durer plus ou moins longtemps que sa pose. */
    rate?: number;
    /** Première et dernière image nettes de la deuxième vidéo, si le bord tombe sur une image parasite. */
    earliest?: number;
    latest?: number;
}

/** Trou trop court pour y arrêter une vidéo. */
const SMALL_GAP = 0.35;
const SAME_PACE = 0.15;
/** La fin d'un passage est le début de l'image d'après : en attendant, on reste sur la dernière à lui. */
const HALF_FRAME = 1001 / 48000;

/** Moment de la deuxième vidéo pour un moment de ce passage. */
export const momentIn = ({ from, offset, rate = 1 }: Piece, time: number): number => from + offset + (time - from) * rate;
const endOf = (piece: Piece): number => momentIn(piece, piece.to);

/** Passages bout à bout ; il ne reste un trou que là où la deuxième vidéo n'a rien à montrer. */
export function joinPieces(pieces: Piece[]): Piece[] {
    const result: Piece[] = [];
    for (const piece of pieces) {
        const previous = result.at(-1);
        if (previous) {
            const change = Math.abs(piece.offset - previous.offset);
            if (change < 0.01) {
                previous.to = piece.to;
                delete previous.latest;
                if (piece.latest !== undefined) previous.latest = piece.latest;
                continue;
            }
            if (piece.from - previous.to <= SMALL_GAP || change <= SAME_PACE) previous.to = piece.from;
        }
        result.push({ ...piece });
    }
    // Quelques images de plus au départ : on commence au tout début commun.
    const start = result[0] && Math.max(0, -result[0].offset);
    if (start !== undefined && Math.abs(result[0]!.from - start) <= SMALL_GAP) result[0]!.from = start;
    return result;
}

/** Part de vitesse ajoutée ou retirée par seconde d'écart. */
const CORRECTION = 8;
const MAX_CORRECTION = 0.8;
/** Au-dessous, les navigateurs refusent : la vidéo attend. */
const MIN_RATE = 0.07;
/** On vise un peu plus loin : le navigateur change de vitesse avec un léger retard, et la suite est connue. */
const AHEAD = 0.06;
const MAX_PACE = 2.5;
/** Vitesse de la deuxième vidéo pour tomber juste un peu plus tard, quand la première sera à « time » + AHEAD. */
export function paceTo(pieces: Piece[], time: number, other: number, rate: number): number {
    const ahead = AHEAD * rate;
    const now = placeFor(pieces, time);
    const then = placeFor(pieces, time + ahead);
    // Changement de plan tout proche : on ne le rejoint pas en accélérant.
    const aim = Math.abs(then.time - now.time - ahead) > RESEEK ? now.time + now.rate * ahead : then.time;
    const value = rate * Math.round(Math.min(MAX_PACE, (aim - other) / ahead) * 20) / 20;
    return value < MIN_RATE ? 0 : value;
}

/** Retard de l'image affichée sur l'heure annoncée par la vidéo : il n'est pas le même d'une vidéo à l'autre. */
export function watchDelay(video: HTMLVideoElement): { value: number; stop: () => void } {
    const delay = { value: 0, stop: () => undefined as void };
    if (!('requestVideoFrameCallback' in video)) return delay;
    let request = 0;
    const onFrame: VideoFrameRequestCallback = (_, { mediaTime }) => {
        const late = video.currentTime - mediaTime;
        if (!video.paused && Math.abs(late) < 0.1) delay.value += (late - delay.value) * 0.1;
        request = video.requestVideoFrameCallback(onFrame);
    };
    request = video.requestVideoFrameCallback(onFrame);
    delay.stop = () => video.cancelVideoFrameCallback(request);
    return delay;
}

/** Sans calage trouvé, les deux vont à la même vitesse : il n'y a qu'un retard ou une avance à rattraper. */
export function followRate(rate: number, drift: number): number {
    const wanted = 1 - Math.max(-MAX_CORRECTION, Math.min(MAX_CORRECTION, drift * CORRECTION));
    const value = rate * Math.round(wanted * 20) / 20;
    return value < MIN_RATE ? 0 : value;
}
/** Changement de décalage trop grand pour être rattrapé en douceur. */
export const RESEEK = 0.1;

export interface Place {
    time: number;
    /** Vitesse à donner à la deuxième vidéo. */
    rate: number;
    /** Durée du moment sans équivalent, en secondes. */
    gap: number;
    offset: number;
    /** Rien ne correspond dans la deuxième vidéo : elle attend le passage suivant. */
    held: boolean;
}

/** Moment de la deuxième vidéo qui va avec ce moment de la première. */
export function placeFor(pieces: Piece[], time: number): Place {
    const piece = pieceAt(pieces, time);
    const { from, to, rate = 1, earliest = -Infinity, latest = Infinity } = piece;
    const next = pieces[pieces.indexOf(piece) + 1];
    const held = time >= to;
    const other = Math.min(latest, Math.max(earliest, momentIn(piece, held ? Math.max(from, to - HALF_FRAME) : time)));
    return {
        time: other, offset: other - time, rate: held ? 0 : rate, held, gap: held ? (next?.from ?? Infinity) - to : 0,
    };
}

/** Passage de la première vidéo à comparer : du premier au dernier dessin. Au-delà, il n'y a plus rien à montrer à côté. */
export function commonRange(pieces: Piece[], duration: number, otherDuration: number): { from: number; to: number } {
    const [first, last] = [pieces[0]!, pieces.at(-1)!];
    const { from, offset, rate = 1 } = last;
    const otherEnd = rate > 0 ? from + (otherDuration - from - offset) / rate : Infinity;
    return { from: Math.max(0, first.from, -first.offset), to: Math.min(duration, last.to, otherEnd) };
}

/** Pareil que « placeFor », mais n'importe où dans la première vidéo : avant le premier dessin et après le dernier, il n'y a rien à montrer. */
export function placeAnywhere(pieces: Piece[], time: number, otherDuration: number): Place {
    // Un dessin choisi au-delà de la fin du reste se voit quand même.
    const [piece, place] = [pieceAt(pieces, time), placeFor(pieces, time)];
    if (time >= piece.from && time < piece.to && place.time >= 0 && place.time < otherDuration) return place;
    const { from, to } = commonRange(pieces, Infinity, otherDuration);
    if (time >= from && time < to) return place;
    const nearest = placeFor(pieces, time < from ? from : Math.max(from, to - HALF_FRAME)).time;
    return { time: nearest, offset: nearest - time, rate: 0, held: true, gap: time < from ? from - time : Infinity };
}

/** Y a-t-il des images qui n'existent que dans la première vidéo ? */
export const hasExtra = (pieces: Piece[]): boolean => pieces.some((piece, index) => (pieces[index + 1]?.from ?? piece.to) - piece.to > HALF_FRAME);

/** Passage qui décide de ce que montre la deuxième vidéo à ce moment. */
export const pieceAt = (pieces: Piece[], time: number): Piece => pieces[Math.max(0, pieces.findLastIndex(piece => piece.from <= time))]!;

/** Remplace un passage par un autre calage. */
export const replacePart = (pieces: Piece[], part: { from: number; to: number }, own: Piece[]): Piece[] =>
    [...withoutPart(pieces, part), ...own].sort((a, b) => a.from - b.from);

/** Retire un passage : la deuxième vidéo n'a rien à y montrer. */
function withoutPart(pieces: Piece[], none: { from: number; to: number }): Piece[] {
    return pieces.flatMap(piece => {
        if (piece.to <= none.from || piece.from >= none.to) return [piece];
        const { latest, ...start } = piece;
        const { earliest, ...end } = piece;
        return [
            ...(none.from - piece.from > HALF_FRAME ? [{ ...start, to: none.from }] : []),
            ...(piece.to - none.to > HALF_FRAME ? [{ ...end, from: none.to, offset: momentIn(piece, none.to) - none.to }] : []),
        ];
    });
}

/** Correction faite à la main : à ce moment de la première vidéo, la deuxième doit en être là. */
export interface Fix { time: number; other: number }
const NO_END = 36_000;

/**
 * Applique des corrections au calage trouvé, quand on ne peut pas lire les images. Chacune vaut pour son passage, et deux
 * dans le même passage se le partagent à mi-chemin. La fenêtre suit : le passage montre les mêmes dessins qu'avant.
 */
export function applyFixes(pieces: Piece[] | null, fixes: Fix[]): Piece[] | null {
    if (!fixes.length) return pieces;
    const sorted = [...fixes].sort((a, b) => a.time - b.time);
    const gap = sorted[0]!.other - sorted[0]!.time;
    const base = pieces?.length ? pieces : [{ from: Math.max(0, -gap), to: NO_END, offset: gap }];
    const owner = (time: number) => Math.max(0, base.findLastIndex(piece => piece.from <= time));
    const result: Piece[] = [];
    base.forEach((piece, index) => {
        const own = sorted.filter(fix => owner(fix.time) === index);
        if (!own.length) return void result.push({ ...piece });
        const { rate = 1 } = piece;
        const shift = (fix: Fix) => (fix.other - momentIn(piece, fix.time)) / (rate || 1);
        own.forEach((fix, order) => {
            const before = own[order - 1];
            const after = own[order + 1];
            const floor = result.at(-1)?.to ?? 0;
            const ceiling = base[index + 1]?.from ?? NO_END;
            const from = before ? (before.time + fix.time) / 2 : Math.min(fix.time, Math.max(floor, piece.from - shift(fix)));
            const to = after ? (fix.time + after.time) / 2 : Math.max(fix.time + 2 * HALF_FRAME, Math.min(ceiling, piece.to - shift(fix)));
            result.push({ from, to: Math.min(to, NO_END), offset: fix.other - from - (fix.time - from) * rate, ...(rate !== 1 && { rate }) });
        });
    });
    return result;
}
