/** Plans qui ont au moins trois étapes, gardés dans le dépôt : Sakugabooru n'est pas relu à chaque visite (voir scripts/making-of.ts). */
import shots from '@/data/making-of.json';
import picks from '@/data/making-of-picks.json';
import { getByIds, PAGE_SIZE, SAFE } from '@/lib/sakuga';
import type { Step } from '@/lib/stage';
import type { ClipCardData } from '@/app/type/sakugabooru';

export interface Shot { clip: ClipCardData; steps: Step[] }

const STEPS_OF = new Map((shots as [number, string][]).map(([id, steps]) => [id, steps.split(' ') as Step[]]));
const PICKS = picks.filter(id => STEPS_OF.has(id));
const OTHERS = [...STEPS_OF.keys()].filter(id => !PICKS.includes(id));

export const LAST_PAGE = Math.max(1, Math.ceil(OTHERS.length / PAGE_SIZE));

/** Un clip retiré du site, ou qui n'est plus tout public, manque simplement. */
const read = async (ids: number[]): Promise<Shot[]> => (await getByIds(ids, SAFE)).map(clip => ({ clip, steps: STEPS_OF.get(clip.id) ?? [] }));

/** Choisis à la main. */
export const getPicks = () => read(PICKS);
/** Tous les autres, les mieux notés d'abord. */
export const getOthers = (page: number) => read(OTHERS.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE));
