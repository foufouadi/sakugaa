/** Plans qui ont au moins trois étapes, gardés dans le dépôt : Sakugabooru n'est pas relu à chaque visite (voir scripts/making-of.ts). */
import shots from '@/data/making-of.json';
import picks from '@/data/making-of-picks.json';
import { getByIds, PAGE_SIZE, SAFE } from '@/lib/sakuga';
import type { Step } from '@/lib/stage';
import type { ClipCardData } from '@/app/type/sakugabooru';

/** Un plan, et l'image de chacune de ses étapes, l'image finie en dernier. */
export interface Shot { clip: ClipCardData; steps: { step: Step; frame: string; poster: string }[] }

/** « layout:123 key:456 » : l'étape, et le dessin qui la montre. */
const FILES_OF = new Map((shots as [number, string][]).map(([id, steps]) => [id, steps.split(' ').map(entry => {
    const [step, file] = entry.split(':');
    return { step: step as Step, file: Number(file) };
})]));
const [FIRST, ...PICKS] = picks.filter(id => FILES_OF.has(id));
const OTHERS = [...FILES_OF.keys()].filter(id => !picks.includes(id));
/** Au plus, pour une même demande à Sakugabooru. */
const BATCH = 100;

/** Le plan montré en grand, en haut de la page. */
export const FEATURED = String(FIRST ?? '');
export const LAST_PAGE = Math.max(1, Math.ceil(OTHERS.length / PAGE_SIZE));

/** Un clip retiré du site, ou qui n'est plus tout public, manque simplement. */
async function read(ids: number[]): Promise<Shot[]> {
    const files = ids.flatMap(id => FILES_OF.get(id)?.map(({ file }) => file) ?? []);
    const batches = Array.from({ length: Math.ceil(files.length / BATCH) }, (_, i) => files.slice(i * BATCH, (i + 1) * BATCH));
    const [clips, ...drawings] = await Promise.all([
        getByIds(ids, SAFE),
        // Sans les dessins, la carte montre quand même l'image finie.
        ...batches.map(batch => getByIds(batch, SAFE).catch(() => [])),
    ]);
    const drawing = new Map(drawings.flat().map(card => [card.id, card]));
    return clips.map(clip => ({
        clip,
        steps: [
            ...(FILES_OF.get(clip.id) ?? []).flatMap(({ step, file }) => {
                const card = drawing.get(file);
                return card ? [{ step, frame: card.frame, poster: card.poster }] : [];
            }),
            { step: 'finished' as const, frame: clip.frame, poster: clip.poster },
        ],
    }));
}

/** Choisis à la main. */
export const getPicks = () => read(PICKS);
/** Tous les autres, les mieux notés d'abord. */
export const getOthers = (page: number) => read(OTHERS.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE));
