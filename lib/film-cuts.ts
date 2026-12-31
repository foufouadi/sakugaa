/** Premières images de chaque plan, dans une animation et dans ses dessins. */
import { lookAt, type Film, type Run } from '@/lib/exact-poses';
import { cutsIn, linksOf, wholeFraming } from '@/lib/poses';

/** Images regardées à la fois : toutes ensemble, elles prendraient trop de mémoire. */
const PART = 240;
/** Deux croquis de scènes différentes se ressemblent plus que deux images finies : même papier clair, même cadre. */
const DRAWN_CUT = 0.8;

export async function filmCuts(a: Film, b: Film, ratio: number, run: Run): Promise<{ cuts: number[]; drawnCuts: number[] }> {
    const look = lookAt(a, b, wholeFraming, ratio, run);
    const cutsFor = async (side: 'a' | 'b') => {
        const links: number[] = [];
        while (links.length < { a, b }[side].images.length) {
            // La dernière image du morceau d'avant est relue : chacune se compare à celle qui la précède.
            const first = Math.max(0, links.length - 1);
            links.push(...linksOf(await look(side, first, links.length + PART - 1)).slice(links.length - first));
        }
        return [0, ...cutsIn(links, true, side === 'b' ? DRAWN_CUT : undefined)];
    };
    return { cuts: await cutsFor('a'), drawnCuts: await cutsFor('b') };
}
