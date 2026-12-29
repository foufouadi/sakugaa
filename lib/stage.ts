import type { ClipVersion } from '@/app/type/sakugabooru';
import modelled from '@/data/seen-in-3d.json';

/**
 * Étape de fabrication d'un post, déduite de ses tags. Du plus précis au plus vague :
 * un dessin est souvent étiqueté à la fois « genga », « layout » et « production_materials ».
 */
const DRAWING_STAGES: [tag: string, label: string][] = [
    ['genga_comparison', 'Comparison'],
    ['storyboard', 'Storyboard'],
    ['correction', 'Corrections'],
    ['genga', 'Key animation'],
    ['douga', 'In-betweens'],
    ['layout', 'Layout'],
    ['rough', 'Rough'],
    // Après les autres : beaucoup de vidéos étiquetées « shiage » montrent surtout des dessins au trait.
    ['shiage', 'Color'],
    ['settei', 'Design sheet'],
    ['production_materials', 'Drawings'],
];

/** Nom de l'étape pour un dessin, ou null pour une animation terminée. */
export function drawingStage(tags: string[]): string | null {
    return DRAWING_STAGES.find(([tag]) => tags.includes(tag))?.[1] ?? null;
}

/** L'animation terminée d'un côté, ses dessins de l'autre ; null s'il n'y a que l'un des deux. */
export function bothStages(versions: ClipVersion[]) {
    const finished = versions.filter(version => !version.stage);
    const drawings = versions.filter(version => version.stage);
    return finished.length && drawings.length ? { finished, drawings } : null;
}

/** Les métiers d'un plan, dans l'ordre où ils se suivent. */
export const STEPS = {
    storyboard: { label: 'Storyboard', text: 'The shot starts as a quick sketch: what we see, and how it moves.' },
    layout: { label: 'Layout', text: 'The shot gets its framing: where the camera is, where everyone stands.' },
    key: { label: 'Key animation', text: 'Animators draw the poses that carry the movement.' },
    corrections: { label: 'Corrections', text: 'Someone else draws over them, so faces and shapes stay consistent.' },
    between: { label: 'In-betweens', text: 'More drawings go between the key ones, so it moves smoothly.' },
    color: { label: 'Color', text: 'The drawings are cleaned up and painted.' },
    model: { label: '3D', text: 'Some things are built in 3D, like a street or a car.' },
    finished: { label: 'Finished shot', text: 'Backgrounds, light and effects are added. That\'s compositing.' },
} as const;
export type Step = keyof typeof STEPS;
export const STEP_ORDER = Object.keys(STEPS) as Step[];

/** De quoi parler d'étapes : avec deux, la comparaison suffit. Image finie comprise. */
export const MIN_STEPS = 3;

const STEP_TAGS: [tag: string, step: Step][] = [
    ['storyboard', 'storyboard'], ['layout', 'layout'], ['genga', 'key'], ['genga_comparison', 'key'],
    ['correction', 'corrections'], ['douga', 'between'], ['shiage', 'color'],
];
/** Une étape et ses fichiers. */
export interface StepGroup { step: Step; files: ClipVersion[] }

/** Les étapes d'un plan, dans l'ordre, avec leurs fichiers. Vide s'il n'y en a pas assez. */
export function groupSteps(versions: ClipVersion[]): StepGroup[] {
    // Une vidéo en dit plus qu'une page de carnet : elle passe devant.
    const moving = (version: ClipVersion) => Number(Boolean(version.movingSrc));
    const groups = STEP_ORDER.map(step => ({ step, files: versions.filter(version => version.step === step).sort((a, b) => moving(b) - moving(a)) })).filter(({ files }) => files.length > 0);
    return groups.length >= MIN_STEPS ? groups : [];
}

/** « cgi » ne dit pas si on voit le modèle : ces fichiers ont été regardés un par un. */
const MODELLED = new Set<number>(modelled);

export interface StageFile { id: number; tags: string[] }

/** Étapes que ses étiquettes permettent ; vide si elles n'en disent rien. */
function possibleSteps({ id, tags }: StageFile): Step[] {
    const steps = new Set(STEP_TAGS.filter(([tag]) => tags.includes(tag)).map(([, step]) => step));
    // Un brouillon de layout reste un layout.
    if (!steps.size && tags.includes('rough')) steps.add('key');
    if (MODELLED.has(id)) steps.add('model');
    return STEP_ORDER.filter(step => steps.has(step));
}

/**
 * Étape de chaque dessin d'un plan. Un fichier a souvent plusieurs étiquettes (layout et genga) : il ne compte que pour une étape,
 * de préférence une que les autres n'ont pas. Deux fichiers aux mêmes étiquettes vont ensemble.
 */
export function stepsOf(files: StageFile[]): Map<number, Step> {
    const groups = new Map<string, { steps: Step[]; ids: number[] }>();
    for (const file of files) {
        const steps = possibleSteps(file);
        const group = groups.get(steps.join()) ?? { steps, ids: [] };
        group.ids.push(file.id);
        if (steps.length) groups.set(steps.join(), group);
    }
    type Group = { steps: Step[]; ids: number[] };
    const sorted = [...groups.values()].sort((a, b) => a.steps.length - b.steps.length || a.steps.join().localeCompare(b.steps.join()));
    const taken = new Map<Step, Group>();
    for (const group of sorted) if (group.steps.length === 1) taken.set(group.steps[0]!, group);
    /** Prend une étape libre, quitte à décaler un autre groupe vers une des siennes. */
    const place = (group: Group, seen: Set<Step>): boolean => group.steps.some(step => {
        const owner = taken.get(step);
        if (owner?.steps.length === 1 || seen.has(step)) return false;
        seen.add(step);
        if (owner && !place(owner, seen)) return false;
        taken.set(step, group);
        return true;
    });
    for (const group of sorted) if (group.steps.length > 1) place(group, new Set());

    const placed = new Map([...taken].map(([step, group]) => [group, step]));
    // Sans étape à lui, il rejoint la plus avancée des siennes : elles sont toutes déjà là.
    return new Map(sorted.flatMap(group => group.ids.map(id => [id, placed.get(group) ?? group.steps.at(-1)!] as const)));
}
