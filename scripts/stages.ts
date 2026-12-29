/**
 * Étapes de fabrication de chaque clip, pour la ligne sous les cartes et le filtre « All stages » (au moins trois étapes).
 * Sakugabooru ne sait pas les chercher : on lit tous les documents de production, puis on les rassemble par clip (« parent »).
 * Le site ajoute seul les dessins arrivés après « last » (lib/sakuga.ts) : à relancer une fois par an, ou si des étiquettes ont changé,
 * avec « npx tsx scripts/stages.ts ». Environ 3 minutes, avec une pause entre les demandes.
 */
import * as fs from 'fs';
import { drawingStage, MIN_STEPS, STEP_ORDER, stepsOf, type Step } from '../lib/stage';

interface Post { id: number; tags: string; score: number; rating: string; parent_id: number | null; has_children: boolean; file_url?: string; file_ext: string }

const FILE = 'data/stages.json';
const PAGE = 1000;
const PAUSE_MS = 3_000;
const VIDEO = /^(mp4|webm|mov)$/;
const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

async function search(tags: string, limit: number, page = 1): Promise<Post[]> {
    const query = new URLSearchParams({ tags, limit: String(limit), page: String(page) });
    for (let attempt = 1; ; attempt++) {
        const res = await fetch(`https://www.sakugabooru.com/post.json?${query}`, { headers: { 'User-Agent': 'Sakugaa/1.0 (https://sakugaa.com)' }, signal: AbortSignal.timeout(60_000) }).catch(() => null);
        const posts = res?.ok ? await res.json().catch(() => null) as Post[] | null : null;
        await wait(PAUSE_MS * attempt);
        if (posts) return posts;
        if (attempt === 4) throw new Error(`${tags}: HTTP ${res?.status ?? 'failed'}`);
    }
}

const isFinished = (post: Post) => Boolean(post.file_url) && VIDEO.test(post.file_ext) && !drawingStage(post.tags.split(' '));

async function main() {
    const drawings = new Map<number, Post>();
    for (let page = 1; ; page++) {
        const posts = await search('production_materials', PAGE, page);
        for (const post of posts) if (post.file_url) drawings.set(post.id, post);
        if (posts.length < PAGE) break;
    }

    const shots = new Map<number, Post[]>();
    for (const post of drawings.values()) {
        const root = post.parent_id ?? post.id;
        shots.set(root, [...shots.get(root) ?? [], post]);
    }
    const all = new Map([...shots].flatMap(([root, files]) => {
        const found = new Set(stepsOf(files.map(({ id, tags }) => ({ id, tags: tags.split(' ') }))).values());
        return found.size ? [[root, STEP_ORDER.filter(step => found.has(step))] as const] : [];
    }));
    const steps = new Map([...all].filter(([, list]) => list.length + 1 >= MIN_STEPS));

    // L'image finie est presque toujours le parent ; sinon, on la cherche parmi ses enfants.
    const finished = new Map<number, Post>();
    const parents = [...steps.keys()].filter(root => !drawings.has(root));
    for (let i = 0; i < parents.length; i += 100) {
        for (const post of await search(`id:${parents.slice(i, i + 100).join(',')}`, 100)) if (isFinished(post)) finished.set(post.id, post);
    }
    for (const root of steps.keys()) {
        if (!drawings.get(root)?.has_children) continue;
        const [best] = (await search(`parent:${root}`, 100)).filter(isFinished).sort((a, b) => b.score - a.score);
        if (best) finished.set(root, best);
    }

    // Comme dans Trending : les clips tout public, les mieux notés d'abord.
    const staged = [...finished.values()].filter(post => post.rating === 's').sort((a, b) => b.score - a.score || b.id - a.id).map(({ id }) => id);
    if (staged.length < 100) throw new Error(`only ${staged.length} shots found`);

    // Clips rangés par étapes : « layout key » → leurs numéros. Un dessin, lui, dit déjà ce qu'il est.
    const byClip = new Map<number, Step[]>([...all].flatMap(([root, list]) => {
        const id = drawings.has(root) ? finished.get(root)?.id : root;
        return id ? [[id, list]] : [];
    }));
    const groups = Map.groupBy([...byClip.keys()].sort((a, b) => a - b), id => byClip.get(id)!.join(' '));
    const lines = [...groups].map(([names, ids]) => `${JSON.stringify(names)}:${JSON.stringify(ids)}`);
    fs.writeFileSync(FILE, `{"last":${Math.max(...drawings.keys())},\n"staged":${JSON.stringify(staged)},\n"steps":{\n${lines.join(',\n')}\n}}\n`);
    console.log(`✓ ${byClip.size} clips with drawings, ${staged.length} with ${MIN_STEPS} steps or more`);
}

main().catch((error: unknown) => {
    console.error(`⚠ ${error instanceof Error ? error.message : String(error)}. ${FILE} was not changed.`);
    process.exit(1);
});
