import type { ClipVersion } from '@/app/type/sakugabooru';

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
