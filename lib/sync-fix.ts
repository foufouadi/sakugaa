/**
 * Calage corrigé par un visiteur : il montre le dessin qui va avec une image, et le reste du plan suit tout seul.
 * Ici : ses choix, de quoi revenir en arrière, et les calculs. L'écran est dans components/fix-sync.tsx.
 */
import { readFilm } from '@/lib/align';
import { createPool } from '@/lib/edges-pool';
import { imageAt, lookAt, middleOf } from '@/lib/exact-poses';
import type { FrameReader } from '@/lib/frame-reader';
import { ratioOf, type Gray } from '@/lib/framing';
import { MAX_FIXES, type SentFix } from '@/lib/match-record';
import { applyFixes, pieceAt, placeFor, replacePart, type Piece } from '@/lib/pieces';
import { cutsIn, linksOf, wholeFraming } from '@/lib/poses';
import type { Scene } from '@/lib/part-search';
import { prepareGuesses, type Guess } from '@/lib/guess';
import { realign, shotOf } from '@/lib/realign';

/** Les deux vidéos lues en entier, et les plans de chacune. */
export type Drawn = Omit<Scene, 'run'>;
/** Images de l'animation regardées à la fois pour trouver ses plans : toutes ensemble, elles prendraient trop de mémoire. */
const PART = 240;
/** Deux croquis de scènes différentes se ressemblent plus que deux images finies : même papier clair, même cadre. */
const DRAWN_CUT = 0.8;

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
        const cutsFor = async (side: 'a' | 'b') => {
            const links: number[] = [];
            while (links.length < { a, b }[side].images.length) {
                // La dernière image du morceau d'avant est relue : chacune se compare à celle qui la précède.
                const first = Math.max(0, links.length - 1);
                links.push(...linksOf(await look(side, first, links.length + PART - 1)).slice(links.length - first));
            }
            return [0, ...cutsIn(links, true, side === 'b' ? DRAWN_CUT : undefined)];
        };
        return { a, b, cuts: await cutsFor('a'), drawnCuts: await cutsFor('b') };
    } finally {
        pool.close();
    }
}

/** Calage montré, et les choix qui y ont mené. */
export interface Fixed { fixes: SentFix[]; pieces: Piece[] | null }

/**
 * « reading » : les vidéos ne sont pas encore lues en entier. « working » : le reste du clip arrive, plan par plan. « done » : tout est là. « around » : sans les images, tout le passage a bougé. « empty » :
 * refusé, il ne resterait rien à comparer.
 */
export type FixStep = 'start' | 'reading' | 'working' | 'done' | 'around' | 'undone' | 'empty';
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
    /** Toutes les images de chaque vidéo, une fois lues. */
    images: [Gray[], Gray[]] | null;
}
/** Le résultat complet n'est pas encore là. */
export const isPending = ({ step }: FixState) => step === 'reading' || step === 'working';

/** Moins d'une demi-image d'écart. */
const SAME_MOMENT = 0.02;

/** La lecture avance : l'écran n'en est pas prévenu à chaque image. */
const READ_STEP = 0.05;

interface Span { from: number; to: number }
/** Sans dessin : cette image seule, tout son plan, ou tout le plan parce que ses dessins ne vont nulle part. */
export type Without = 'image' | 'shot' | 'dropped';

export class SyncFix {
    state: FixState;
    #sent: Fixed;
    #seen = new WeakSet<Fixed>();
    /** Avant chaque choix. */
    #earlier: Fixed[];
    /** Image du dernier choix, numérotée à partir de 1. */
    #frame = 0;
    /** Calage d'avant les choix faits pour cette image. */
    #base: Fixed;
    /** Images dont il a déjà vu le résultat. */
    #tried = new Set<number>();
    /** Choix qui ne vident que leur image. */
    #only = new WeakSet<SentFix>();
    /** Remet tout comme avant le dernier choix, s'il est refusé. */
    #refuse = () => {};
    /** undefined tant que les vidéos ne sont pas lues. */
    #scene: Drawn | null | undefined;
    #reading: Promise<Drawn | null>;
    #images: [Gray[], Gray[]] | null = null;
    #read = 0;
    #guesses: Promise<Guess> | undefined;
    #life = new AbortController();
    #work = new AbortController();

    /** « before » : calage d'avant la correction d'un autre visiteur, à portée de « Undo ». */
    constructor(read: ReadScene, start: Fixed, before: Fixed | null, private onChange: (state: FixState) => void) {
        this.#earlier = before ? [before] : [];
        this.#sent = this.#base = start;
        this.state = { fixed: start, step: 'start', more: false, share: 0, canUndo: this.#earlier.length > 0, unsent: false, seen: false, images: null };
        this.#reading = read(this.#life.signal, share => {
            if (share < this.#read + READ_STEP) return;
            this.#read = share;
            if (this.state.step === 'reading') this.#tell('reading', { share });
        }).catch(() => null).then(scene => {
            this.#scene = scene;
            this.#images = scene && [scene.a.images, scene.b.images];
            // L'écran montre les images dès qu'elles sont lues.
            if (scene) this.#tell(this.state.step, this.state);
            return scene;
        });
    }

    /** L'image et son dessin sont justes : le reste du plan est cherché tout de suite ; « without » : il n'y a pas de dessin. « image » : du début à la fin de cette image. */
    choose(fix: SentFix, image: Span, without: Without | null = null) {
        // Un autre choix pour la même image remplace le premier, et tout ce qu'il avait entraîné ; « Undo » y ramène quand même.
        const before = this.#frame === fix.frame ? this.#base : this.state.fixed;
        const pieces = replacePart(before.pieces ?? [], image, without ? [] : [{ ...image, offset: fix.other - image.from, rate: 0 }]);
        if (!pieces.length) return this.#tell('empty');
        this.#stop();
        const [{ fixed }, count, frame, base] = [this.state, this.#earlier.length, this.#frame, this.#base];
        this.#refuse = () => {
            this.#earlier.length = count;
            this.#frame = frame;
            this.#base = base;
            this.#tell('empty', { fixed });
        };
        this.#earlier.push(fixed);
        this.#frame = fix.frame;
        this.#base = before;
        const fixes = [...before.fixes.filter(({ frame }) => frame !== fix.frame), without ? { ...fix, none: image } : fix].slice(-MAX_FIXES);
        if (without === 'image') this.#only.add(fixes.at(-1)!);
        const chosen = { fixes, pieces };
        this.#tell('working', { fixed: chosen });
        void this.#follow(chosen, before);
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

    /** Dessins les plus probables pour cette image, tous deux comptés à partir de 0 ; aucun si les vidéos ne se lisent pas. */
    async guess(image: number): Promise<number[]> {
        const scene = await this.#reading;
        if (!scene || this.#life.signal.aborted) return [];
        this.#guesses ??= this.#prepare(scene);
        try {
            return (await this.#guesses)(image);
        } catch (error) {
            if (!this.#life.signal.aborted) console.error('Propositions', error);
            return [];
        }
    }

    async #prepare(scene: Drawn): Promise<Guess> {
        const pool = createPool(this.#life.signal);
        try {
            const { pieces } = this.state.fixed;
            const { a, b } = scene;
            const drawn = !pieces ? [] : a.starts.slice(0, -1).flatMap((_, image) => {
                const place = placeFor(pieces, middleOf(a, image));
                return place.held || place.time < 0 || middleOf(a, image) < pieces[0]!.from ? [] : [{ image, drawing: imageAt(b, place.time) }];
            });
            return await prepareGuesses({ ...scene, run: runWith(pool) }, drawn.filter((_, at) => at % Math.ceil(drawn.length / 3) === 0));
        } finally {
            pool.close();
        }
    }

    /** Du début à la fin du plan corrigé en dernier, pour le revoir en entier ; null si on ne connaît pas les plans. */
    get shot(): Span | null {
        const last = this.state.fixed.fixes.at(-1);
        if (!this.#scene || !last) return null;
        const [{ starts }, [first, end]] = [this.#scene.a, shotOf(this.#scene, last.frame - 1)];
        return { from: starts[first]!, to: starts[end + 1]! };
    }

    close() {
        this.#stop();
        this.#life.abort();
        this.onChange = () => {};
    }

    #stop() {
        this.#work.abort();
        this.#work = new AbortController();
    }

    #tell(step: FixStep, { fixed = this.state.fixed, more = false, share = 0 }: Partial<Pick<FixState, 'fixed' | 'more' | 'share'>> = {}) {
        this.state = { fixed, step, more, share, canUndo: this.#earlier.length > 0, unsent: fixed !== this.#sent, seen: this.#seen.has(fixed), images: this.#images };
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
            const marks = fixes.map(fix => ({ image: fix.frame - 1, drawing: fix.none ? null : fix.drawing - 1, sure: this.#tried.has(fix.frame), only: this.#only.has(fix) }));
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
    #moveAround(chosen: Fixed, before: Fixed) {
        const { fixes } = chosen;
        const last = fixes.at(-1)!;
        if (this.#only.has(last)) return this.#tell('around', { fixed: chosen });
        // Ses autres choix ne bougent pas, sauf ceux d'un passage retiré depuis.
        const stays = ({ time, other, none }: SentFix) => !none && before.pieces && Math.abs(placeFor(before.pieces, time).time - other) < SAME_MOMENT;
        const pieces = last.none && before.pieces ? replacePart(before.pieces, pieceAt(before.pieces, last.time), [])
            : applyFixes(before.pieces, fixes.filter(fix => fix === last || stays(fix)));
        if (pieces?.length) this.#tell('around', { fixed: { fixes, pieces } });
        else this.#refuse();
    }
}
