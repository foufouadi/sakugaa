/** Studios : quel clip a quel studio, ce que l'admin change, et ce que deviennent les signalements. */
import { describe, it } from 'node:test';
import type { AnimeParts } from '../../lib/anime-parts';
import { studioWorks } from '../../lib/anime-parts';
import { addedVersion, parseStudio, parseWork, studiosOf, toAddedTags, type AddedLine } from '../../lib/clip-tags';
import { studioHref } from '../../lib/featured-artists';
import { studioAnime, studioName } from '../../lib/studios';
import { cleanTags, moderateTags, tagsResponse, type TagList } from '../../server/clip-tags';
import type { ReadyEnv } from '../../server/env';
import { memoryDatabase, same } from './tools';

const ORIGIN = 'https://sakugaa.com';
const SNK = 'shingeki_no_kyojin';
Object.assign(globalThis, { caches: { default: { match: async () => undefined, put: async () => undefined } } });
const memory = memoryDatabase();
// Le site ne crée la table des parts du jour qu'une fois, et un autre essai l'a peut-être déjà fait dans sa propre base.
memory.sqlite.exec('CREATE TABLE users (id TEXT PRIMARY KEY, name TEXT, banned INTEGER); CREATE TABLE day_budget (day TEXT NOT NULL, what TEXT NOT NULL, who TEXT NOT NULL, used INTEGER NOT NULL, PRIMARY KEY (day, what, who))');
const env = { DB: memory.db } as unknown as ReadyEnv;

const row = (clip: number, tag: string, series: string, at = 1): AddedLine => ({ clip, tag, kind: 'studio', at, series, start: null, stop: null });
const post = (path: string, body: object) => new Request(ORIGIN + path, { method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json' }, body: JSON.stringify(body) });
const admin = async (action: string, body: object) => (await moderateTags(post(`/api/admin/tags/${action}`, body), action, env)).status;
const wrong = async (body: object) => (await tagsResponse(post('/api/tags/wrong', { title: 'T', image: '', ...body }), new URL('/api/tags/wrong', ORIGIN), env)).status;
const list = async () => await (await moderateTags(new Request(`${ORIGIN}/api/admin/tags`), undefined, env)).json() as TagList;
const state = () => memory.sqlite.prepare("SELECT clip || ' ' || tag || ' ' || status AS line FROM clip_tags ORDER BY clip, tag").all().map(one => one.line);
/** Une table vide, puis ces studios acceptés. */
async function start(...rows: [clip: number, tag: string, series: string][]) {
    await list();
    memory.sqlite.exec('DELETE FROM clip_tags; DELETE FROM tag_reports');
    for (const [clip, tag, series] of rows) memory.sqlite.prepare("INSERT INTO clip_tags (clip, tag, kind, status, series, title, image, created_at, decided_at) VALUES (?, ?, 'studio', 'accepted', ?, '', '', 1, 1)").run(clip, tag, series);
}

describe('Studios', () => {
    it('un nom écrit autrement mène au même studio', () => {
        same(['Kyoani', 'wit', 'MAPPA', 'Studio Bones', 'Production IG', 'A1 Pictures', 'White Fox', '<b>'].map(parseStudio), ['kyoto_animation', 'wit_studio', 'mappa', 'bones', 'production_i.g', 'a-1_pictures', 'white_fox', null]);
        same(['mappa', 'wit_studio', 'p.a._works', 'a-1_pictures'].map(studioName), ['MAPPA', 'Wit Studio', 'P.A. Works', 'A-1 Pictures']);
        same(['wit_studio', 'p.a._works'].map(studioHref), ['/studios/wit-studio', '/studios/p.a._works']);
    });
    it('un anime, ou une seule de ses saisons', () => {
        same([parseWork(SNK), parseWork(`${SNK} season:2`)], [{ anime: SNK, season: null }, { anime: SNK, season: 2 }]);
        same(['', 'season:2', `${SNK} season:0`, `${SNK} s2`, `${SNK} season:2 more`, '-naruto', 'rating*', 5].map(parseWork), Array(8).fill(null));
    });
    it('chaque clip a le studio de sa saison', () => {
        const tags = toAddedTags([row(1, 'wit_studio', `${SNK} season:1`), row(2, 'wit_studio', `${SNK} season:2`), row(3, 'mappa', `${SNK} season:4`), row(4, 'mappa', 'dororo')]);
        const of = (anime: string, source: string) => studiosOf(tags, [anime, 'fire'], source);
        same(['#01', '#26 (S2 #01)', '#60 (S4 #01)', '#14 (S3 #02)', 'NCOP1', ''].map(source => of(SNK, source)), [['wit_studio'], ['wit_studio'], ['mappa'], [], [], []]);
        same([of('dororo', ''), of('naruto', '#01')], [['mappa'], []]);
    });
    it('une franchise entière, sauf les séries faites par un autre studio', () => {
        const tags = toAddedTags([row(1, 'sunrise', 'gundam'), row(2, 'sunrise_beyond', 'gundam_build_divers_re:rise'), row(3, 'shin-ei_animation', 'crayon_shinchan'), row(4, 'science_saru', 'super_shiro')]);
        const of = (...names: string[]) => studiosOf(tags, names, '');
        same([of('gundam'), of('gundam', 'mobile_suit_gundam_unicorn'), of('gundam', 'gundam_build_divers_re:rise'), of('gundam', 'gundam_build_metaverse')], [['sunrise'], ['sunrise'], ['sunrise_beyond'], []]);
        same([of('crayon_shinchan'), of('crayon_shinchan', 'super_shiro')], [['shin-ei_animation'], ['science_saru']]);
    });
    it('la saison du clip est proposée d\'abord ; sans saison connue, rien n\'est choisi', () => {
        const parts: AnimeParts = { [`${SNK}_series`]: [[`${SNK} season:1`, 'Season 1', 9], [`${SNK} season:2`, 'Season 2', 9], [`${SNK}_the_final_season`, 'Season 4 (Final)', 9]] };
        const first = (series: string) => { const { works, sure } = studioWorks(parts, series); return [works[0]?.[0], sure]; };
        same(first(`season:2 ${SNK}_series ${SNK}`), [`${SNK} season:2`, true]);
        same(first(`${SNK}_series ${SNK}`)[1], false);
        same(first(`${SNK}_the_final_season`), [`${SNK}_the_final_season`, true]);
    });
    it('un anime partagé entre deux studios est montré saison par saison, sinon en entier', () => {
        const tags = toAddedTags([row(1, 'wit_studio', `${SNK} season:1`), row(2, 'wit_studio', `${SNK} season:2`), row(3, 'mappa', `${SNK}_the_final_season`), row(4, 'mappa', 'jujutsu_kaisen'), row(5, 'mappa', 'jujutsu_kaisen_season_2')]);
        same(studioAnime(tags, 'wit_studio').map(({ href }) => href), ['/anime/shingeki-no-kyojin?tags=season%3A1', '/anime/shingeki-no-kyojin?tags=season%3A2']);
        same(studioAnime(tags, 'mappa').map(({ href }) => href), ['/anime/jujutsu-kaisen-series', '/anime/shingeki-no-kyojin-the-final-season']);
    });
    it('les pages des studios sont refaites quand un studio change, pas les autres', () => {
        const [before, after] = [[row(1, 'mappa', SNK)], [row(1, 'mappa', SNK), row(2, 'bones', 'naruto', 2)]].map(toAddedTags);
        const version = (tags: typeof before, path: string) => addedVersion(tags!, new URL(path, ORIGIN));
        for (const path of ['/studios', '/studios/mappa']) same(version(before, path) === version(after, path), false, path);
        for (const path of ['/', '/anime/naruto', '/clips/9']) same([version(before, path), version(after, path)], ['', ''], path);
    });
});

describe('Studios dans l\'admin', () => {
    it('accepter : la saison choisie est gardée, une saison mal écrite est refusée', async () => {
        await start();
        same((await tagsResponse(post('/api/tags', { clip: 7, title: 'T', image: '', series: ['season:2', SNK], tags: [{ name: 'Wit Studio', kind: 'studio' }] }), new URL('/api/tags', ORIGIN), env)).status, 200);
        same([(await list()).waiting.map(({ tag, series }) => [tag, series]), state()], [[['wit_studio', `season:2 ${SNK}`]], ['7 wit_studio waiting']]);
        const tag = { tag: 'wit_studio', name: 'wit_studio', kind: 'studio' };
        same(await admin('accept', { clip: 7, tags: [{ ...tag, work: `season:2 ${SNK}` }] }), 400);
        same(await admin('accept', { clip: 7, tags: [{ ...tag, work: `${SNK} season:2` }] }), 200);
        same((await list()).accepted.map(({ series }) => series), [`${SNK} season:2`]);
    });
    it('« Wrong? » : compté, le bon nom retenu, et rien ne change sur le site', async () => {
        await start([1, 'madhouse', 'dandadan']);
        same([await wrong({ clip: 5, from: 1, tag: 'madhouse' }), await wrong({ clip: 6, from: 1, tag: 'madhouse' }), await wrong({ clip: 6, from: 1, tag: 'madhouse', better: 'science saru' })], [200, 200, 200]);
        same((await list()).reports.map(({ tag, count, better, seen }) => [tag, count, better, seen]), [['madhouse', 2, 'science_saru', 5]]);
        same(state(), ['1 madhouse accepted']);
        same([await wrong({ clip: 5, from: 1, tag: 'madhouse', better: 'madhouse' }), await wrong({ clip: 5, from: 1, tag: 'madhouse', better: '???' }), await wrong({ clip: 5, from: 99, tag: 'madhouse' })], [400, 400, 200]);
        same((await list()).reports.length, 1);
    });
    it('« Remplacer » : le bon nom prend la place du faux dans toute la saison, et nulle part ailleurs', async () => {
        await start([1, 'madhouse', `${SNK} season:1`], [2, 'madhouse', `${SNK} season:1`], [3, 'madhouse', `${SNK} season:2`], [4, 'madhouse', 'monster']);
        await wrong({ clip: 9, from: 1, tag: 'madhouse', better: 'wit' });
        same([await admin('replace', { clip: 1, tags: [{ tag: 'madhouse', name: 'madhouse' }] }), await admin('replace', { clip: 1, tags: [{ tag: 'madhouse', name: 'wit studio' }] })], [400, 200]);
        same(state(), ['1 madhouse refused', '1 wit_studio accepted', '2 madhouse refused', '3 madhouse accepted', '4 madhouse accepted']);
        same([(await list()).accepted.find(({ tag }) => tag === 'wit_studio')?.series, (await list()).reports], [`${SNK} season:1`, []]);
    });
    it('« Retirer partout » : la saison entière, et elle seule', async () => {
        await start([1, 'madhouse', `${SNK} season:1`], [2, 'madhouse', `${SNK} season:1`], [3, 'madhouse', `${SNK} season:2`], [4, 'mappa', `${SNK} season:1`], [5, 'madhouse', '']);
        await wrong({ clip: 9, from: 2, tag: 'madhouse' });
        same(await admin('refuse', { clip: 2, tags: [{ tag: 'madhouse' }] }), 200);
        same([state(), (await list()).reports], [['1 madhouse refused', '2 madhouse refused', '3 madhouse accepted', '4 mappa accepted', '5 madhouse accepted'], []]);
        // Ce clip seulement : les autres gardent le leur.
        await admin('refuse', { clip: 5, tags: [{ tag: 'madhouse' }] });
        same(state().filter(line => String(line).endsWith('madhouse accepted')), ['3 madhouse accepted']);
    });
    it('« Garder » : les signalements suivants sont ignorés 30 jours, puis reviennent', async () => {
        await start([1, 'mappa', 'dororo']);
        await wrong({ clip: 9, from: 1, tag: 'mappa' });
        same(await admin('keep', { clip: 1, tags: [{ tag: 'mappa' }] }), 200);
        await wrong({ clip: 9, from: 1, tag: 'mappa' });
        same([state(), (await list()).reports], [['1 mappa accepted'], []]);
        memory.sqlite.exec('UPDATE tag_reports SET decided_at = decided_at - 31 * 86400');
        await cleanTags(env);
        await wrong({ clip: 9, from: 1, tag: 'mappa' });
        same((await list()).reports.map(({ tag, count }) => [tag, count]), [['mappa', 1]]);
    });
});
