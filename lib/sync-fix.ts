/**
 * Calage corrigé par un visiteur : il montre le dessin qui va avec une image, et le reste du plan suit tout seul.
 * Ici : ses choix, de quoi revenir en arrière, et les calculs. L'écran est dans components/fix-sync.tsx.
 */
import { readFilm } from '@/lib/align';
import { createPool } from '@/lib/edges-pool';
import { lookAt } from '@/lib/exact-poses';
import type { FrameReader } from '@/lib/frame-reader';
import { ratioOf } from '@/lib/framing';
import { MAX_FIXES, type SentFix } from '@/lib/match-record';
import { applyFixes, pieceAt, placeFor, replacePart, type Piece } from '@/lib/pieces';
import { cutsIn, linksOf, wholeFraming } from '@/lib/poses';
import type { Scene } from '@/lib/part-search';
import { realign, shotOf } from '@/lib/realign';

/** Les deux vidéos lues en entier, et les plans de l'animation. */
export type Drawn = Omit<Scene, 'run'>;
/** Images de l'animation regardées à la fois pour trouver ses plans : toutes ensemble, elles prendraient trop de mémoire. */
const PART = 240;

const runWith = ({ run }: ReturnType<typeof createPool>) => ({ describe: run, score: run, search: run, frame: run });

/** Lit les deux vidéos ; null si ce navigateur ne sait pas sortir les images. « onRead » : part déjà lue. */
export type ReadScene = (signal: AbortSignal, onRead: (share: number) => void) => Promise<Drawn | null>;
export async function openScene(films: [FrameReader, FrameReader], sources: [string, string], signal: AbortSignal, onRead: (share: number) => void): Promise<Drawn | null> {
    const shares = [0, 0];
    const pool = createPool(signal);
    try {
        const [a, b] = await Promise.all(films.map((film, side) => readFilm(pool.run, sources[side]!, film.source, signal, share => {
            shares[side] = share;
            onRead((shares[0]! + shares[1]!) / 2);
        })));
        if (!a || !b) return null;
        const look = lookAt(a, b, wholeFraming, ratioOf(a.images[0]!), runWith(pool));
        const links: number[] = [];
        while (links.length < a.images.length) {
            // La dernière image du morceau d'avant est relue : chacune se compare à celle qui la précède.
            const first = Math.max(0, links.length - 1);
            links.push(...linksOf(await look('a', first, links.length + PART - 1)).slice(links.length - first));
        }
        return { a, b, cuts: [0, ...cutsIn(links, true)] };
    } finally {
        pool.close();
    }
}

/** Calage montré, et les choix qui y ont mené. */
export interface Fixed { fixes: SentFix[]; pieces: Piece[] | null }

/**
 * « choosing » : il cherche encore le bon dessin. « reading » : les vidéos ne sont pas encore lues en entier. « working » : le
 * reste du clip arrive, plan par plan. « done » : tout est là. « around » : sans les images, tout le passage a bougé. « empty » :
 * refusé, il ne resterait rien à comparer.
 */
export type FixStep = 'start' | 'choosing' | 'reading' | 'working' | 'done' | 'around' | 'undone' | 'empty';
export interface FixState {
    fixed: Fixed;
    step: FixStep;
    /** Le dernier choix a aussi corrigé d'autres plans. */
    more: boolean;
    /** Part déjà lue des vidéos (« reading »), ou déjà calculée (« working »). */
    share: number;
    canUndo: boolean;
    /** Ce calage n'est pas encore envoyé. */
    unsent: boolean;
    /** Le visiteur l'a revu en lecture. */
    seen: boolean;
}
/** Le résultat complet n'est pas encore là. */
export const isPending = ({ step }: FixState) => step === 'choosing' || step === 'reading' || step === 'working';

/** Après le dernier geste, avant de chercher le reste du plan. */
const SETTLE_MS = 600;

/** Moins d'une demi-image d'écart. */
const SAME_MOMENT = 0.02;

/** La lecture avance : l'écran n'en est pas prévenu à chaque image. */
const READ_STEP = 0.05;

interface Span { from: number; to: number }

export class SyncFix {
    state: FixState;
    #sent: Fixed;
    #seen = new WeakSet<Fixed>();
    /** Avant chaque choix. */
    #earlier: Fixed[];
    /** Image du dernier choix, numérotée à partir de 1. */
    #frame = 0;
    /** Images dont il a déjà vu le résultat. */
    #tried = new Set<number>();
    /** Remet tout comme avant le dernier choix, s'il est refusé. */
    #refuse = () => {};
    /** undefined tant que les vidéos ne sont pas lues. */
    #scene: Drawn | null | undefined;
    #reading: Promise<Drawn | null>;
    #read = 0;
    #life = new AbortController();
    #work = new AbortController();
    #timer: ReturnType<typeof setTimeout> | undefined;

    /** « before » : calage d'avant la correction d'un autre visiteur, à portée de « Undo ». */
    constructor(read: ReadScene, start: Fixed, before: Fixed | null, private onChange: (state: FixState) => void) {
        this.#earlier = before ? [before] : [];
        this.#sent = start;
        this.state = { fixed: start, step: 'start', more: false, share: 0, canUndo: this.#earlier.length > 0, unsent: false, seen: false };
        this.#reading = read(this.#life.signal, share => {
            if (share < this.#read + READ_STEP) return;
            this.#read = share;
            if (this.state.step === 'reading') this.#tell('reading', { share });
        }).catch(() => null).then(scene => (this.#scene = scene));
    }

    /** L'image et son dessin sont justes ; « none » : l'image n'a pas de dessin. « image » : du début à la fin de cette image. */
    choose(fix: SentFix, image: Span, none = false) {
        // Un autre choix pour la même image remplace le premier, et tout ce qu'il avait entraîné.
        const again = this.#frame === fix.frame;
        const before = again ? this.#earlier.at(-1)! : this.state.fixed;
        const pieces = replacePart(before.pieces ?? [], image, none ? [] : [{ ...image, offset: fix.other - image.from, rate: 0 }]);
        if (!pieces.length) return this.#tell('empty');
        this.#stop();
        const [{ fixed }, count, frame] = [this.state, this.#earlier.length, this.#frame];
        this.#refuse = () => {
            this.#earlier.length = count;
            this.#frame = frame;
            this.#tell('empty', { fixed });
        };
        if (!again) this.#earlier.push(before);
        this.#frame = fix.frame;
        const fixes = [...before.fixes.filter(({ frame }) => frame !== fix.frame), none ? { ...fix, none: image } : fix].slice(-MAX_FIXES);
        this.#tell('choosing', { fixed: { fixes, pieces } });
        this.#timer = setTimeout(() => this.hurry(), none ? 0 : SETTLE_MS);
    }

    /** N'attend plus la fin des gestes pour chercher le reste du plan. */
    hurry() {
        if (this.#timer === undefined) return;
        clearTimeout(this.#timer);
        this.#timer = undefined;
        void this.#follow(this.state.fixed, this.#earlier.at(-1)!);
    }

    /** Le visiteur vient de revoir ce résultat ; rien ne part avant. */
    watched() {
        if (isPending(this.state)) return;
        this.#seen.add(this.state.fixed);
        this.#tell(this.state.step, this.state);
    }

    /** Ce résultat vient de partir : l'outil est prêt pour une autre image. */
    sent() {
        this.#sent = this.state.fixed;
        this.#tell('start');
    }

    undo() {
        const before = this.#earlier.pop();
        if (!before) return;
        this.#stop();
        this.#frame = 0;
        this.#tell('undone', { fixed: before });
    }

    /** Début du plan corrigé en dernier, pour le revoir en entier ; null si on ne connaît pas les plans. */
    get start(): number | null {
        const last = this.state.fixed.fixes.at(-1);
        return this.#scene && last ? this.#scene.a.starts[shotOf(this.#scene, last.frame - 1)[0]] ?? null : null;
    }

    close() {
        this.#stop();
        this.#life.abort();
        this.onChange = () => {};
    }

    #stop() {
        clearTimeout(this.#timer);
        this.#timer = undefined;
        this.#work.abort();
        this.#work = new AbortController();
    }

    #tell(step: FixStep, { fixed = this.state.fixed, more = false, share = 0 }: Partial<Pick<FixState, 'fixed' | 'more' | 'share'>> = {}) {
        this.state = { fixed, step, more, share, canUndo: this.#earlier.length > 0, unsent: fixed !== this.#sent, seen: this.#seen.has(fixed) };
        this.onChange(this.state);
    }

    /** Le reste du plan suit le dernier choix. */
    async #follow(chosen: Fixed, before: Fixed): Promise<void> {
        const { signal } = this.#work;
        const { fixes } = chosen;
        if (this.#scene === undefined) this.#tell('reading', { share: this.#read });
        const scene = await this.#reading;
        if (signal.aborted) return;
        if (!scene) return this.#moveAround(chosen, before);
        this.#tell('working');
        const pool = createPool(signal);
        try {
            const marks = fixes.map(({ frame, drawing, none }) => ({ image: frame - 1, drawing: none ? null : drawing - 1, sure: this.#tried.has(frame) }));
            let [fixed, more] = [chosen, false];
            await realign({ ...scene, run: runWith(pool) }, before.pieces, marks, (share, change) => {
                if (signal.aborted) return;
                if (change) {
                    [fixed, more] = [{ fixes, pieces: change.pieces }, change.more];
                    this.#tried.add(fixes.at(-1)!.frame);
                }
                // Chaque plan se montre dès qu'il est prêt ; un calage vide un instant n'est pas encore un refus.
                this.#tell('working', { share, more, ...(fixed.pieces?.length && { fixed }) });
            });
            if (signal.aborted) return;
            if (fixed.pieces?.length) this.#tell('done', { fixed, more });
            else this.#refuse();
        } catch (error) {
            if (signal.aborted) return;
            console.error('Calage', error);
            this.#moveAround(chosen, before);
        } finally {
            pool.close();
        }
    }

    /** Sans les images, on ne connaît pas les plans : tout le passage trouvé par la recherche suit, ou disparaît. */
    #moveAround({ fixes }: Fixed, before: Fixed) {
        const last = fixes.at(-1)!;
        // Ses autres choix ne bougent pas, sauf ceux d'un passage retiré depuis.
        const stays = ({ time, other, none }: SentFix) => !none && before.pieces && Math.abs(placeFor(before.pieces, time).time - other) < SAME_MOMENT;
        const pieces = last.none && before.pieces ? replacePart(before.pieces, pieceAt(before.pieces, last.time), [])
            : applyFixes(before.pieces, fixes.filter(fix => fix === last || stays(fix)));
        if (pieces?.length) this.#tell('around', { fixed: { fixes, pieces } });
        else this.#refuse();
    }
}
