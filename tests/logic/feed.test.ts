/** Le fil « For you » : ce qui plaît revient, sans enfermer ni répéter. */
import { describe, it } from 'node:test';
import type { ClipCardData } from '../../app/type/sakugabooru';
import { alternate, Feed, readTaste, type Taste } from '../../lib/feed';
import { feedStats } from '../../server/audience';
import { same } from './tools';

const clip = (id: number, title: string, animators = '') => ({ id, title, animators }) as ClipCardData;
/** Hasard toujours pareil d'un essai à l'autre. */
const dice = (seed = 7) => () => (seed = seed * 16807 % 2147483647) / 2147483647;
const NONE: ReadonlySet<number> = new Set();
const names = [...'abcdefghij'].map(letter => `Anime ${letter.toUpperCase()}`);
let ids = 0;
const site = async (_source: string) => Array.from({ length: 40 }, (_, i) => clip(++ids, names[i % names.length]!, 'Someone'));
const run = async (feed: Feed, taste: Taste, count: number, seen = NONE) => {
    for (let i = 0; i < count; i++) if (!await feed.next(taste, seen)) break;
    return feed.clips;
};

describe('Goûts', () => {
    it('un favori compte plus qu\'un clip regardé, et un clip passé compte contre', () => {
        const taste = readTaste({ favorites: [clip(1, 'One Piece', 'Megumi Ishitani')], liked: [clip(4, 'Flcl')], watched: [clip(2, 'Naruto', 'Norio Matsumoto')], skipped: [clip(3, 'Bleach')] });
        same([taste.get('megumi_ishitani'), taste.get('flcl'), taste.get('norio_matsumoto'), taste.get('bleach')], [3, 2, 0.5, -1]);
    });
    it('le même clip passé puis aimé reste aimé', () => {
        const one = clip(1, 'Naruto');
        same(readTaste({ favorites: [one], liked: [], watched: [], skipped: [one] }).get('naruto'), 2);
    });
});

describe('Suite du fil', () => {
    it('« Both » alterne animations et dessins, sans rien perdre', () => {
        same(alternate(['a', 'b', 'c'], ['1']), ['a', '1', 'b', 'c']);
        same(alternate([], ['1', '2']), ['1', '2']);
    });
    it('sans goûts connus, propose quand même des clips, jamais deux fois le même', async () => {
        const clips = await run(new Feed(site, dice()), new Map(), 60);
        same([clips.length, new Set(clips.map(({ id }) => id)).size], [60, 60]);
    });
    it('des goûts bien connus font la moitié du fil, un seul favori n\'en fait qu\'une petite part', async () => {
        const liked = async (count: number) => {
            const taste = new Map(Array.from({ length: count }, (_, i) => [`aime_${i}`, 5] as const));
            const mine = async (source: string) => (source.startsWith('aime_') ? Array.from({ length: 40 }, () => clip(++ids, source)) : site(source));
            return (await run(new Feed(mine, dice()), taste, 100)).filter(({ title }) => title.startsWith('aime_')).length;
        };
        const [known, single] = [await liked(10), await liked(1)];
        same([known > 45, known <= 60, single > 0, single < 20], [true, true, true, true], `${known} et ${single}`);
    });
    it('un même anime ne passe pas deux fois de suite', async () => {
        const clips = await run(new Feed(site, dice()), new Map([['anime_a', 9]]), 60);
        same(clips.some(({ title }, i) => title === clips[i - 1]?.title), false);
    });
    it('évite ce qui a été passé', async () => {
        const count = async (taste: Taste) => (await run(new Feed(site, dice()), taste, 60)).filter(({ title }) => title === 'Anime A').length;
        same(await count(new Map([['anime_a', -6]])) < await count(new Map()), true);
    });
    it('s\'arrête quand tout a été vu, et oublie un nom inconnu', async () => {
        const few = async (source: string) => (source === 'best' ? [clip(-1, 'A'), clip(-2, 'B')] : []);
        same((await run(new Feed(few, dice()), new Map([['nobody', 9]]), 10)).length, 2);
        same((await run(new Feed(few, dice()), new Map(), 10, new Set([-1, -2]))).length, 0);
    });
    it('une panne ne perd pas ce qui était déjà là', async () => {
        let down = true;
        const feed = new Feed(async source => { if (down) throw new Error('502'); return site(source); }, dice());
        same(await feed.next(new Map(), NONE).then(() => 'ok', () => 'panne'), 'panne');
        down = false;
        same(await feed.next(new Map(), NONE), true);
    });
});

describe('For you dans les statistiques', () => {
    const row = (visitor: string, what: string, n = 1) => ({ visitor, what, n });
    it('additionne les clips d\'une personne, et compte chacune une fois par action', () => {
        const stats = feedStats([row('a', 'seen:1'), row('b', 'seen:3'), row('b', 'seen:4'), row('b', 'like', 5), row('c', 'seen:30'), row('c', 'like'), row('c', 'seen:x'), row('d', 'comments')]);
        same([stats.people, stats.scrolled, stats.clips, stats.median], [4, 2, 39, 7]);
        same(stats.depths.map(({ people }) => people), [2, 0, 1, 1]);
        same(stats.actions.like, { people: 2, times: 6 });
    });
    it('sans personne, rien ne casse', () => same(feedStats([]).median, 0));
});

describe('Ouvrir For you sur un clip', () => {
    it('le montre après celui en cours, sans jamais le doubler', async () => {
        const feed = new Feed(site, dice());
        const [one, other] = [clip(900001, 'A'), clip(900002, 'B')];
        feed.open(one);
        same([feed.clips.length, feed.at], [1, 0]);
        await run(feed, new Map(), 4);
        const before = feed.clips[3]!;
        feed.open(other);
        same([feed.at, feed.clips[1]?.id, feed.clips.length], [1, other.id, 6]);
        feed.open(before);
        same([feed.clips[feed.at]?.id, feed.clips.filter(({ id }) => id === before.id).length, feed.clips.length], [before.id, 1, 6]);
        feed.open(one);
        same([feed.clips[feed.at]?.id, feed.clips.length], [one.id, 6], 'déjà passé : il revient');
    });
});
