/** Faux Sakugabooru : des clips inventés, avec de vrais noms d'anime. Le vrai n'est jamais appelé pendant les essais. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const FIXTURES = join(__dirname, '..', 'fixtures');
const DATA = 'https://www.sakugabooru.com/data';

/** Fichiers de tests/fixtures. « finished » et « drawings » montrent la même animation (voir tests/browser/compare.spec.ts). */
type File = 'finished.mp4' | 'drawings.mp4' | 'other.mp4' | 'still.png' | 'moving.gif';
const SIZES: Record<File, [number, number]> = { 'finished.mp4': [854, 480], 'drawings.mp4': [854, 480], 'other.mp4': [854, 480], 'still.png': [854, 480], 'moving.gif': [427, 240] };
interface Post { id: number; tags: string; score: number; rating: string; parent_id: number | null; has_children: boolean; created_at: number; source: string; file: File; md5: string }

const TYPES = { artist: 1, copyright: 3, general: 0 } as const;
const ANIME = ['my_hero_academia', 'one_piece', 'naruto', 'jujutsu_kaisen', 'dandadan', 'bleach', 'mob_psycho_100', 'chainsaw_man'];
/** Ceux-là servent aux essais des studios (tests/browser/studios.spec.ts) : un anime qui en change, et d'autres à corriger. */
export const SEASONS = 'shingeki_no_kyojin';
export const LAST_SEASON = 'shingeki_no_kyojin_the_final_season';
const STUDIO_ANIME = [SEASONS, LAST_SEASON, 'space_dandy', 'kill_la_kill', 'mawaru_penguindrum', 'flip_flappers', 'dennou_coil', 'ninku', 'soul_eater', 'cowboy_bebop'];
const ARTISTS = ['yutaka_nakamura', 'norio_matsumoto', 'yoshihiko_umakoshi', 'bahi_jd', 'arifumi_imai'];
const TECHNIQUES = ['effects', 'fighting', 'smears', 'debris', 'running', 'hair', 'fabric', 'smoke', 'fire', 'explosions', 'liquid', 'character_acting'];
const typeOf = (tag: string): keyof typeof TYPES => ([...ANIME, ...STUDIO_ANIME].includes(tag.replace(/_series$/, '')) ? 'copyright' : ARTISTS.includes(tag) ? 'artist' : 'general');

/** Chaque clip a son propre fichier : deux essais ne se gênent jamais. */
export const fileName = (id: number) => id.toString(16).padStart(32, '0');
export const posts: Post[] = [];
const add = (id: number, file: File, tags: string[], more: Partial<Post> = {}) => posts.push({
    id, file, md5: fileName(id), tags: [...new Set([...tags, ...(tags.includes('my_hero_academia') ? ['my_hero_academia_series'] : [])])].sort().join(' '), score: 1_000 - id % 997, rating: 's', parent_id: null, has_children: false,
    created_at: Math.floor(Date.now() / 1000) - (500_000 - id) * 5, source: `#${1 + id % 24}`, ...more,
});

for (let i = 0; i < 60; i++) {
    add(400_000 + i, i % 2 ? 'finished.mp4' : 'other.mp4', [ANIME[i % ANIME.length]!, ARTISTS[i % 3]!, 'animated', TECHNIQUES[i % 12]!, TECHNIQUES[(i * 5) % 12]!]);
}

/** Un plan fini, et ses dessins. */
function shot(id: number, drawings: [file: File, ...tags: string[]][], file: File = 'finished.mp4') {
    add(id, file, ['my_hero_academia', 'yutaka_nakamura', 'animated', 'fighting'], { has_children: true });
    drawings.forEach(([drawing, ...tags], i) => add(id + 1 + i, drawing, ['my_hero_academia', 'yutaka_nakamura', 'production_materials', ...tags], { parent_id: id }));
}
/** Les plans dont se servent les essais : chacun le sien, sur ordinateur puis sur téléphone. */
const NAMES = ['compare', 'fix', 'cancel', 'unrelated', 'download', 'shared', 'color', 'steps', 'buttons', 'answers'] as const;
export type ShotName = typeof NAMES[number];
export const shotId = (name: ShotName, phone = false) => 410_000 + NAMES.indexOf(name) * 1_000 + (phone ? 50_000 : 0);
const DRAWINGS: Partial<Record<ShotName, [file: File, ...tags: string[]][]>> = {
    unrelated: [['other.mp4', 'genga']],
    color: [['drawings.mp4', 'shiage']],
    steps: [['still.png', 'storyboard'], ['drawings.mp4', 'layout'], ['moving.gif', 'genga'], ['still.png', 'genga']],
    // Une deuxième version, pour changer de dessins sans fermer.
    buttons: [['drawings.mp4', 'genga'], ['other.mp4', 'layout']],
};
for (const name of NAMES) for (const phone of [false, true]) shot(shotId(name, phone), DRAWINGS[name] ?? [['drawings.mp4', 'genga']]);
export const EXPLICIT = 420_100;
add(EXPLICIT, 'finished.mp4', ['chainsaw_man', 'bahi_jd', 'animated', 'liquid'], { rating: 'e' });
export const STILL = 420_101;
add(STILL, 'still.png', ['chainsaw_man', 'bahi_jd', 'production_materials', 'settei']);
export const MOVING = 420_102;
add(MOVING, 'moving.gif', ['chainsaw_man', 'bahi_jd', 'production_materials', 'genga']);
/** Trois clips par saison, écrite dans leur source comme chez Sakugabooru. */
export const seasonClip = (season: 1 | 2 | 3 | 4, n = 0) => 430_000 + season * 10 + n;
for (const season of [1, 2, 3, 4] as const) for (let n = 0; n < 3; n++) add(seasonClip(season, n), n % 2 ? 'other.mp4' : 'finished.mp4', [season === 4 ? LAST_SEASON : SEASONS, 'arifumi_imai', 'animated', 'fighting'], { source: season === 1 || season === 4 ? `#0${n + 1}` : `#${season}${n} (S${season} #0${n + 1})` });
/** Trois clips pour chacun des autres. */
export const animeClip = (anime: string, n = 0) => 430_100 + STUDIO_ANIME.indexOf(anime) * 10 + n;
for (const anime of STUDIO_ANIME.slice(2)) for (let n = 0; n < 3; n++) add(animeClip(anime, n), 'finished.mp4', [anime, 'arifumi_imai', 'animated', 'running']);
posts.sort((a, b) => b.id - a.id);

function toJson({ file, md5, ...post }: Post) {
    const ext = file.split('.')[1]!;
    const [width, height] = SIZES[file];
    const url = `${DATA}/${md5}.${ext}`;
    return { ...post, author: 'someone', md5, file_size: 500_000, file_ext: ext, file_url: url, sample_url: url, jpeg_url: url, preview_url: `${DATA}/preview/${md5}.jpg`, width, height };
}

function search(query: string): Post[] {
    const words = query.split(' ').filter(Boolean);
    // « ~a ~b » : l'un ou l'autre.
    const either = words.filter(word => word.startsWith('~')).map(word => word.slice(1));
    let list = posts.filter(post => !either.length || either.some(tag => post.tags.split(' ').includes(tag)));
    for (const word of words.filter(word => !word.startsWith('~'))) {
        const [name = '', value = ''] = word.split(/:(.*)/s);
        if (name === 'order') { if (value === 'score') list.sort((a, b) => b.score - a.score); }
        else if (name === 'id') { const ids = value.split(',').map(Number); list = list.filter(post => ids.includes(post.id)); }
        else if (name === 'md5') list = list.filter(post => post.md5 === value);
        else if (name === 'parent') list = list.filter(post => post.parent_id === Number(value) || post.id === Number(value));
        else if (name === 'rating') list = list.filter(post => post.rating === value[0]);
        else if (name === 'date') list = list.filter(post => post.created_at >= Date.parse(value.replace('>=', '')) / 1000);
        else if (name === 'source') list = list.filter(post => (value.startsWith('*') ? post.source.includes(value.replaceAll('*', '')) : post.source.startsWith(value.replace(/\*$/, ''))));
        else if (name === 'vote') continue;
        else if (word.startsWith('-')) list = list.filter(post => !post.tags.split(' ').includes(word.slice(1)));
        else list = list.filter(post => post.tags.split(' ').includes(word));
    }
    return list;
}

const json = (data: unknown) => new Response(JSON.stringify(data), { headers: { 'content-type': 'application/json' } });
const missing = () => new Response('Not found', { status: 404 });
const MIME: Record<string, string> = { mp4: 'video/mp4', png: 'image/png', gif: 'image/gif', jpg: 'image/jpeg' };
export const fixture = (name: string) => readFileSync(join(FIXTURES, name));

/** Un fichier, en entier ou seulement le morceau demandé. */
function send(name: string, range: string | null): Response {
    const bytes = fixture(name);
    const headers = { 'content-type': MIME[name.split('.')[1]!]!, 'accept-ranges': 'bytes', 'cache-control': 'public, max-age=600' };
    const part = /^bytes=(\d+)-(\d*)$/.exec(range ?? '');
    if (!part) return new Response(bytes, { headers: { ...headers, 'content-length': String(bytes.length) } });
    const from = Number(part[1]);
    const to = Math.min(bytes.length - 1, part[2] ? Number(part[2]) : bytes.length - 1);
    if (from >= bytes.length) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${bytes.length}` } });
    return new Response(bytes.subarray(from, to + 1), { status: 206, headers: { ...headers, 'content-range': `bytes ${from}-${to}/${bytes.length}`, 'content-length': String(to - from + 1) } });
}

/** Recherches reçues, pour vérifier ce que le site demande vraiment. */
export const searches: string[] = [];

export function booru(url: URL, range: string | null): Response {
    const q = url.searchParams;
    const tags = q.get('tags') ?? '';
    if (url.pathname === '/post.json') {
        searches.push(tags);
        // En panne pour cette recherche-là seulement : les autres essais continuent.
        if (tags.includes('site_down')) return new Response('down', { status: 503 });
        const limit = Number(q.get('limit') ?? 40);
        const page = Number(q.get('page') ?? 1);
        const found = search(tags).slice((page - 1) * limit, page * limit);
        if (q.get('api_version') !== '2') return json(found.map(toJson));
        const used = [...new Set(found.flatMap(post => post.tags.split(' ')))];
        return json({ posts: found.map(toJson), tags: Object.fromEntries(used.map(tag => [tag, typeOf(tag)])) });
    }
    if (url.pathname === '/post.xml') return new Response(`<?xml version="1.0"?><posts count="${search(tags).length}" offset="0"></posts>`, { headers: { 'content-type': 'application/xml' } });
    if (url.pathname === '/tag.json') {
        const all = [...ANIME, ...STUDIO_ANIME, ...ARTISTS, ...TECHNIQUES].map((name, id) => ({ id: id + 1, name, count: search(name).length, type: TYPES[typeOf(name)] }));
        const wanted = all.filter(({ name, type }) => name.includes(q.get('name') ?? '') && (!q.has('type') || type === Number(q.get('type'))));
        return json(wanted.sort((a, b) => b.count - a.count).slice(0, Number(q.get('limit') ?? 50)));
    }
    if (url.pathname === '/artist.json' || url.pathname === '/comment.json') return json([]);
    const file = /^\/data\/(preview\/|sample\/)?([a-f0-9]{32})\.\w+$/.exec(url.pathname);
    const post = file && posts.find(({ md5 }) => md5 === file[2]);
    if (!post) return missing();
    return send(file[1] === 'preview/' ? 'preview.jpg' : post.file, range);
}
