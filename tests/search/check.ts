/**
 * Aucune recherche ne doit changer sans qu'on le veuille.
 *
 *   npm run test:search              compare tout avec la référence
 *   npm run test:search -- --accept  les changements sont voulus : ils deviennent la référence
 *
 * 1. Chaque nom que la recherche connaît (animateurs, anime et leurs autres noms, personnages, étiquettes), des fautes
 *    de frappe et toutes les saisons, sur des listes gelées : seul un changement du code peut changer le résultat.
 *    Règle : un nom mène à lui-même. Ce qui fait autrement est écrit dans known.json.
 * 2. Les recherches de searches.json, choisies une par une, sur les vraies listes du site (public/).
 */
import { fork } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { brotliCompressSync, brotliDecompressSync, constants } from 'node:zlib';
import { seasonNumber } from '../../lib/anime-parts';
import { toTag } from '../../lib/pretty-tag';
import { buildIndex, isOtherScript, suggestAll, understand, type TagIndex } from '../../lib/tag-index';

const ROOT = join(__dirname, '..', '..');
const LISTS = join(__dirname, 'lists.json.br');
const KNOWN = join(__dirname, 'known.json');
const SEARCHES = join(__dirname, 'searches.json');
const SHOWN = 25;
/** Fautes essayées sur les noms les plus connus de chaque genre. */
const FAMOUS = 300;

const FILES = { tags: 'search-index', names: 'anime-names', latin: 'anime-names-latin', parts: 'anime-parts', characters: 'characters' } as const;
type Lists = Record<keyof typeof FILES, never>;
interface Case { kind: string; text: string; normal: string }
type Searches = Record<string, { finds: string; suggests: string[] }>;

const readLists = (): Lists => Object.fromEntries(Object.entries(FILES).map(([name, file]) => [name, JSON.parse(readFileSync(join(ROOT, 'public', `${file}.json`), 'utf8'))])) as Lists;
const frozen = (): Lists => JSON.parse(brotliDecompressSync(readFileSync(LISTS)).toString('utf8'));

/** Comme sur le site : les noms en japonais, coréen… ne servent que si l'on tape ainsi. */
function searcher(lists: Lists) {
    const index = (names: never): TagIndex => buildIndex({ ...lists.tags as object, names, parts: lists.parts, characters: lists.characters } as unknown as Parameters<typeof buildIndex>[0]);
    const latin = index(lists.latin);
    const all = index(lists.names);
    const pick = (text: string) => (isOtherScript(text) ? all : latin);
    return {
        latin, all,
        finds: (text: string) => { const { tags, missed, otherAnime } = understand(pick(text), text); return [tags.join(' '), missed && `? ${missed}`, otherAnime.length && `/ ${otherAnime.join(' ')}`].filter(Boolean).join(' '); },
        suggests: (text: string) => suggestAll(pick(text), text, () => true).map(({ name }) => name),
    };
}

/** Toujours les mêmes fautes : une lettre oubliée, puis deux lettres échangées. */
function misspelt(name: string): string[] {
    const at = Math.floor(name.length / 2);
    if (name.length < 7 || name[at] === ' ' || name[at + 1] === ' ' || name[at] === name[at + 1]) return [];
    return [name.slice(0, at) + name.slice(at + 1), name.slice(0, at) + name[at + 1] + name[at] + name.slice(at + 2)];
}

function cases({ latin, all }: { latin: TagIndex; all: TagIndex }): Case[] {
    const list: Case[] = [];
    const plain = (tag: string) => tag.replace(/_/g, ' ');
    const whole = (tag: string) => (latin.byName.has(`${tag}_series`) ? `${tag}_series` : tag);
    for (const { entry: [name, kind] } of latin.tags) list.push({ kind: { a: 'animateurs', s: 'anime', t: 'étiquettes' }[kind], text: plain(name), normal: name });
    for (const { text, entry } of all.others) list.push({ kind: 'autres noms', text, normal: entry[0] });
    for (const { text, entry } of all.characters.values()) list.push({ kind: 'personnages', text, normal: entry[0] });
    for (const wanted of ['a', 's']) {
        for (const { entry: [name] } of latin.tags.filter(({ entry }) => entry[1] === wanted).slice(0, FAMOUS)) {
            for (const text of misspelt(plain(name.replace(/_series$/, '')))) list.push({ kind: 'fautes de frappe', text, normal: whole(name) });
        }
    }
    const names = JSON.parse(JSON.stringify(latin.parts)) as TagIndex['parts'];
    const other = new Map<string, string[]>();
    for (const { text, entry } of latin.others) if (!/\d|season|saison/i.test(text)) other.set(entry[0], [...(other.get(entry[0]) ?? []), text]);
    for (const [root, parts] of Object.entries(names)) for (const part of parts) {
        const season = seasonNumber(part);
        if (!season) continue;
        for (const name of [plain(root.replace(/_series$/, '')), ...(other.get(root) ?? []).slice(0, 3)]) for (const text of [`${name} season ${season}`, `${name} s${season}`]) list.push({ kind: 'saisons', text, normal: part[0] });
    }
    const seen = new Set<string>();
    return list.filter(({ kind, text }) => { const key = `${kind}:${text}`; return !seen.has(key) && Boolean(seen.add(key)); });
}
const keyOf = ({ kind, text }: Case) => `${kind} : ${text}`;

/** Le travail est partagé entre les cœurs de l'ordinateur. */
function part(number: number, total: number) {
    const search = searcher(frozen());
    const odd: Record<string, string> = {};
    cases(search).forEach((one, i) => {
        if (i % total !== number) return;
        const found = search.finds(one.text);
        if (found !== one.normal) odd[keyOf(one)] = found;
    });
    process.send!(odd, () => process.exit(0));
}

async function sweep(): Promise<Record<string, string>> {
    const total = Math.max(1, Math.min(8, availableParallelism()));
    const parts = await Promise.all(Array.from({ length: total }, (_, number) => new Promise<Record<string, string>>((done, failed) => {
        const child = fork(__filename, ['--part', String(number), String(total)], { execArgv: process.execArgv });
        let answer: Record<string, string> | undefined;
        child.on('message', message => { answer = message as Record<string, string>; });
        child.on('exit', code => (answer ? done(answer) : failed(new Error(`le contrôle s'est arrêté (code ${code})`))));
    })));
    return Object.fromEntries(parts.flatMap(one => Object.entries(one)).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

function show(title: string, lines: string[]) {
    if (!lines.length) return;
    console.log(`\n${title} (${lines.length})`);
    for (const line of lines.slice(0, SHOWN)) console.log(`  ${line}`);
    if (lines.length > SHOWN) console.log(`  … et ${lines.length - SHOWN} autres`);
}

async function main() {
    const accept = process.argv.includes('--accept');
    const live = readLists();
    if (accept) writeFileSync(LISTS, brotliCompressSync(JSON.stringify(live), { params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_LGWIN]: 24 } }));

    // 1. Tous les noms connus, sur les listes gelées.
    const known = JSON.parse(readFileSync(KNOWN, 'utf8')) as Record<string, string>;
    const now = await sweep();
    const old = frozen();
    const all = cases(searcher(old));
    const normal = new Map(all.map(one => [keyOf(one), one.normal]));
    const changed = [...normal].flatMap(([key, usual]) => {
        const [before, after] = [known[key] ?? usual, now[key] ?? usual];
        return before === after ? [] : [{ key, before, after, better: after === usual }];
    });

    // 2. Les recherches choisies, sur les listes du jour.
    const searches = JSON.parse(readFileSync(SEARCHES, 'utf8')) as Searches;
    const search = searcher(live);
    const exists = (found: string) => found.split(' ').every(tag => !tag || tag.startsWith('season:') || search.latin.byName.has(tag));
    const wrong: string[] = [];
    const gone: string[] = [];
    const fresh: Searches = {};
    for (const [text, { finds, suggests }] of Object.entries(searches)) {
        const found = search.finds(text);
        const offered = search.suggests(text);
        fresh[text] = { finds: found, suggests: offered.slice(0, 3) };
        // L'étiquette attendue n'existe plus chez Sakugabooru : ce n'est pas le code.
        const wanted = finds.split(' ? ')[0]!.split(' / ')[0]!;
        const lost = wanted !== toTag(text) && !exists(wanted);
        if (finds !== found) (lost ? gone : wrong).push(`« ${text} » : ${finds || 'rien'}  →  ${found || 'rien'}`);
        const missing = suggests.filter(name => !offered.includes(name) && exists(name));
        if (missing.length) wrong.push(`« ${text} », en tapant : ${missing.join(', ')} n'est plus proposé`);
    }
    // Une liste vide ou à moitié téléchargée casserait la recherche sans rien changer au code.
    const size = (value: unknown): number => (Array.isArray(value) ? value.length : Object.keys(value as object).length);
    const counts = (lists: Lists) => ({ étiquettes: size((lists.tags as { tags: unknown }).tags), 'autres noms': size(lists.names), 'autres noms en lettres latines': size(lists.latin), saisons: size(lists.parts), personnages: size(lists.characters) });
    const before = counts(old);
    const short = Object.entries(counts(live)).filter(([name, count]) => count < before[name as keyof typeof before] * 0.97).map(([name, count]) => `${name} : ${before[name as keyof typeof before]}  →  ${count}`);

    if (accept) {
        writeFileSync(KNOWN, `${JSON.stringify(now, null, 1)}\n`);
        writeFileSync(SEARCHES, `{\n${Object.entries(fresh).map(([text, answer]) => ` ${JSON.stringify(text)}: ${JSON.stringify(answer)}`).join(',\n')}\n}\n`);
    }
    const line = ({ key, before: was, after }: typeof changed[number]) => `${key} : ${was}  →  ${after || 'rien'}`;
    show(accept ? 'Recherches choisies, changées' : 'Recherches choisies qui ne donnent plus la même chose', wrong);
    show('Noms qui ne mènent plus au même endroit', changed.filter(({ better }) => !better).map(line));
    show('Noms qui mènent maintenant à eux-mêmes', changed.filter(({ better }) => better).map(line));
    show('Listes qui ont fondu', short);
    show('À savoir : étiquettes disparues chez Sakugabooru', gone);
    const problems = wrong.length + changed.length + short.length;
    console.log(`\n${normal.size} recherches comparées, plus ${Object.keys(searches).length} choisies une par une.`);
    if (accept) return console.log('Tout ceci est maintenant la référence.');
    if (!problems) return console.log('Aucune régression.');
    console.log(`${problems} différence${problems > 1 ? 's' : ''}. Si c'est voulu : npm run test:search -- --accept`);
    process.exitCode = 1;
}

if (process.argv[2] === '--part') part(Number(process.argv[3]), Number(process.argv[4]));
else main().catch(error => { console.error(error); process.exit(1); });
