/**
 * Plans qui ont au moins trois étapes de fabrication, pour /making-of et le filtre « All stages ». Sakugabooru ne sait pas les chercher : on lit tous
 * les documents de production, puis on les rassemble par plan (« parent »).
 * Le site ajoute seul les plans arrivés après « last » (voir lib/staged.ts) : à relancer une fois par an, ou si des étiquettes ont changé,
 * avec « npx tsx scripts/making-of.ts ». Environ 3 minutes, avec une pause entre les demandes.
 * La sélection du haut de la page est choisie à la main, dans data/making-of-picks.json.
 */
import * as fs from 'fs';
import { drawingStage, MIN_STEPS, STEP_ORDER, stepsOf } from '../lib/stage';

interface Post { id: number; tags: string; score: number; rating: string; parent_id: number | null; has_children: boolean; file_url?: string; file_ext: string }

const FILE = 'data/making-of.json';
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
    const steps = new Map([...shots].flatMap(([root, files]) => {
        const stepOf = stepsOf(files.map(({ id, tags }) => ({ id, tags: tags.split(' ') })));
        // Pour chaque étape, le fichier que la carte montrera : une vidéo d'abord, puis le mieux noté.
        const best = [...files].sort((a, b) => Number(VIDEO.test(b.file_ext)) - Number(VIDEO.test(a.file_ext)) || b.score - a.score);
        const found = STEP_ORDER.flatMap(step => {
            const file = best.find(({ id }) => stepOf.get(id) === step);
            return file ? [`${step}:${file.id}`] : [];
        });
        return found.length + 1 >= MIN_STEPS ? [[root, found] as const] : [];
    }));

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

    const all = [...steps].flatMap(([root, list]) => {
        const post = finished.get(root);
        return post ? [{ post, steps: list }] : [];
    });
    // Comme dans Trending : les clips tout public, les mieux notés d'abord.
    const kept = all.filter(({ post }) => post.rating === 's').sort((a, b) => b.post.score - a.post.score || b.post.id - a.post.id);
    if (kept.length < 100) throw new Error(`only ${kept.length} shots found`);
    fs.writeFileSync(FILE, `{"last":${Math.max(...drawings.keys())},"shots":[\n${kept.map(({ post, steps: list }) => JSON.stringify([post.id, list.join(' ')])).join(',\n')}\n]}\n`);
    console.log(`✓ ${all.length} shots with ${MIN_STEPS} steps or more, ${kept.length} written`);
}

main().catch((error: unknown) => {
    console.error(`⚠ ${error instanceof Error ? error.message : String(error)}. ${FILE} was not changed.`);
    process.exit(1);
});
