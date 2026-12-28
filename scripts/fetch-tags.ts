import * as fs from 'fs';
import { nameKey } from '../lib/name-key';

interface SourceTag { id: number; name: string; count: number; type: number }
interface SourceAlias { name: string; alias_id: number; pending: boolean }

const ARTISTS = 'public/artists.json';
const ANIME = 'public/anime.json';
const INDEX = 'public/search-index.json';
const ANIME_NAMES = 'public/anime-names.json';
/** Les mêmes, sans les noms qui n'ont que des lettres d'une autre écriture. */
const LATIN_NAMES = 'public/anime-names-latin.json';
/** Les autres noms pèsent lourd : seulement ceux, courts, des anime qui ont assez de clips. */
const NAMED_FROM = 20;
const NAME_LENGTH = 40;
/** Écrits par scripts/anime-names.ts. */
const NAMES = JSON.parse(fs.readFileSync('data/anime-names.json', 'utf8')) as Record<string, string[]>;
/** Abréviations ajoutées à la main : elles passent avant les autres noms. */
const EXTRA = JSON.parse(fs.readFileSync('data/anime-names-extra.json', 'utf8')) as Record<string, string[]>;
const EXTRA_KEYS = new Set(Object.values(EXTRA).flat().map(nameKey));
const HIDDEN = new Set(JSON.parse(fs.readFileSync('data/hidden-anime.json', 'utf8')) as string[]);
const ALIAS_PAGES = 60;
/** Les étiquettes générales qui annoncent au plus ce nombre de clips sont recomptées. */
const RARE = 5;
const AT_ONCE = 6;
const MAX_MISSED = 12;
const ARTIST_TYPE = 1;
const ANIME_TYPE = 3;

/** Un serveur qui ne répond pas ne doit pas bloquer la construction du site. */
const get = (path: string, seconds = 20) => fetch(`https://www.sakugabooru.com/${path}`, { signal: AbortSignal.timeout(seconds * 1000) });
const reason = (error: unknown) => error instanceof Error ? error.message : String(error);

async function main() {
    // Toutes les étiquettes d'un coup : plusieurs Mo.
    const res = await get('tag.json?limit=0&order=count', 90);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json() as SourceTag[];
    if (!Array.isArray(data) || data.length === 0) throw new Error('empty response');
    // Anime dont aucun clip n'est visible : même traitement qu'une étiquette vide.
    for (const tag of data) if (HIDDEN.has(tag.name)) tag.count = 0;
    const artists = data.filter(t => t.type === ARTIST_TYPE && t.count > 0 && t.name !== 'artist_unknown');
    // Une étiquette sans clip ne mène à rien : elle n'est pas proposée.
    fs.writeFileSync(ARTISTS, JSON.stringify(artists.map(t => [t.name, t.count])));
    const anime = data.filter(t => t.type === ANIME_TYPE && t.count > 0);
    fs.writeFileSync(ANIME, JSON.stringify(anime.map(t => [t.name, t.count])));
    const names = anime.filter(t => t.count >= NAMED_FROM || EXTRA[t.name])
        .map(t => [t.name, [...(EXTRA[t.name] ?? []), ...(NAMES[t.name] ?? []).filter(name => name.length <= NAME_LENGTH && !EXTRA_KEYS.has(nameKey(name)))]] as const)
        .filter(([, list]) => list.length > 0);
    fs.writeFileSync(ANIME_NAMES, JSON.stringify(Object.fromEntries(names)));
    const latin = names.map(([tag, list]) => [tag, list.filter(name => /[\p{Script=Latin}\p{N}]/u.test(nameKey(name)))] as const).filter(([, list]) => list.length > 0);
    fs.writeFileSync(LATIN_NAMES, JSON.stringify(Object.fromEntries(latin)));
    console.log(`✓ ${data.length} tags, ${artists.length} artists and ${anime.length} anime written`);
    const aliases = await fetchAliases(data).catch(error => {
        const kept = previousAliases(data);
        console.warn(`⚠ Aliases not refreshed (${reason(error)}), keeping the ${Object.keys(kept).length} known ones`);
        return kept;
    });
    await writeIndex(data, aliases);
}

/** Synonymes validés par Sakugabooru (« car » → « vehicle »). */
async function fetchAliases(tags: SourceTag[]): Promise<Record<string, string>> {
    const byId = new Map(tags.map(t => [t.id, t]));
    const aliases: Record<string, string> = {};
    for (let page = 1; page <= ALIAS_PAGES; page++) {
        const res = await get(`tag_alias.json?page=${page}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const list = await res.json() as SourceAlias[];
        if (list.length === 0) break;
        for (const { name, alias_id, pending } of list) {
            const target = byId.get(alias_id);
            if (!pending && target && target.count > 0 && target.name !== name) aliases[name] = target.name;
        }
    }
    return aliases;
}

/** Synonymes de la dernière fois, sauf ceux qui ne mènent plus à rien. */
function previousAliases(tags: SourceTag[]): Record<string, string> {
    if (!fs.existsSync(INDEX)) return {};
    const { aliases = {} } = JSON.parse(fs.readFileSync(INDEX, 'utf8')) as { aliases?: Record<string, string> };
    const visible = new Set(tags.filter(t => t.count > 0).map(t => t.name));
    return Object.fromEntries(Object.entries(aliases).filter(([, target]) => visible.has(target)));
}

/**
 * Index de la recherche tolérante : chaque étiquette avec son genre (animateur, anime ou
 * étiquette) et son nombre de clips, plus les synonymes. Voir lib/tag-index.ts.
 */
async function writeIndex(tags: SourceTag[], aliases: Record<string, string>) {
    await recountRareTags(tags);
    const kind = (type: number) => (type === ARTIST_TYPE ? 'a' : type === ANIME_TYPE ? 's' : 't');
    const entries = tags
        .filter(t => t.count > 0 && t.name !== 'artist_unknown')
        .map(t => [t.name, kind(t.type), t.count]);
    fs.writeFileSync(INDEX, JSON.stringify({ tags: entries, aliases }));
    console.log(`✓ search index: ${entries.length} tags, ${Object.keys(aliases).length} aliases`);
}

/**
 * Le compte de Sakugabooru inclut les clips supprimés : « fightiing » annonce 1 clip mais n'en
 * montre aucun. On recompte les étiquettes rares (souvent des fautes de frappe), et celles
 * qui n'ont plus de clip visible tombent à 0, donc hors des suggestions.
 */
async function recountRareTags(tags: SourceTag[]) {
    const rare = tags.filter(t => t.type !== ARTIST_TYPE && t.type !== ANIME_TYPE && t.count > 0 && t.count <= RARE);
    let dropped = 0;
    let missed = 0;
    for (let i = 0; i < rare.length; i += AT_ONCE) {
        await Promise.all(rare.slice(i, i + AT_ONCE).map(async tag => {
            const res = await get(`post.xml?limit=1&tags=${encodeURIComponent(tag.name)}`).catch(() => null);
            const count = res?.ok ? /count="(\d+)"/.exec(await res.text().catch(() => ''))?.[1] : undefined;
            if (count === undefined) return void missed++;
            tag.count = Number(count);
            if (tag.count === 0) dropped++;
        }));
        // Sakugabooru ne suit plus : les comptes annoncés feront l'affaire.
        if (missed >= MAX_MISSED) break;
    }
    console.log(`✓ ${rare.length} rare tags recounted, ${dropped} without visible clips${missed ? `, ${missed} without answer` : ''}`);
}

// Si Sakugabooru est en panne, on garde les listes déjà présentes au lieu de
// faire échouer tout le déploiement.
main().catch((error) => {
    console.warn(`⚠ Tags not refreshed (${reason(error)}), keeping existing files`);
    if (!fs.existsSync(ARTISTS) || !fs.existsSync(ANIME) || !fs.existsSync(INDEX)) process.exit(1);
});
