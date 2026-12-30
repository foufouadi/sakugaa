/** Favoris, liens partagés et noms de compte : ce qu'un visiteur ne doit jamais perdre. */
import { beforeEach, describe, it } from 'node:test';
import type { ClipCardData } from '../../app/type/sakugabooru';
import { LOCAL_PATH, parseComment, parseName } from '../../lib/account-rules';
import { playerLink, readPlayerStart } from '../../lib/player-link';
import { same, wait } from './tools';

const store = new Map<string, string>();
const doc = { cookie: '', title: '', referrer: '' };
const accounts: Record<string, number[]> = {};
let who = 'anna';
let down = false;
const card = (id: number) => ({ id, title: `Clip ${id}` }) as ClipCardData;
const local = () => (JSON.parse(store.get('sakugaa-favorites') ?? '[]') as ClipCardData[]).map(({ id }) => id);

type Library = typeof import('../../lib/favorites');
/** Une nouvelle page : tout repart de zéro, sauf ce que garde le navigateur. */
function visit(): Library {
    for (const name of Object.keys(require.cache)) if (/[\\/]sakugaa.*[\\/]lib[\\/]|[\\/]lib[\\/](favorites|account)\.ts$/.test(name)) delete require.cache[name];
    return require('../../lib/favorites') as Library;
}
const show = async (page: Library) => { await page.addFavorites([]); await wait(20); };

function start(device: number[], account: number[], owner: string | null = 'anna') {
    store.clear();
    for (const name of Object.keys(accounts)) delete accounts[name];
    accounts.anna = account;
    [who, down, doc.cookie] = ['anna', false, 'signed_in=1'];
    store.set('sakugaa-favorites', JSON.stringify(device.map(card)));
    if (owner) store.set('sakugaa-favorites-owner', owner);
}

describe('Favoris', () => {
    beforeEach(() => {
        Object.assign(globalThis, {
            localStorage: { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => void store.set(key, value), removeItem: (key: string) => void store.delete(key) },
            location: { pathname: '/', search: '' }, document: doc, window: { addEventListener() {}, removeEventListener() {} },
            fetch: async (url: string, init?: RequestInit) => {
                if (url === '/api/me') return down ? new Response('{}', { status: 503 }) : Response.json({ user: doc.cookie ? { id: who, name: who, avatar: null, admin: false, unread: 0 } : null });
                if (!url.startsWith('/api/favorites')) return Response.json({ ok: true });
                if (down) return new Response('{}', { status: 503 });
                const list = accounts[who] ??= [];
                const body = init?.body ? JSON.parse(String(init.body)) as { clips?: ClipCardData[]; ids?: number[] } : {};
                if (init?.method === 'PUT') { const ids = body.clips!.map(({ id }) => id); accounts[who] = [...ids.filter(id => !list.includes(id)), ...list]; }
                else if (init?.method === 'DELETE') { const ids = body.ids ?? [Number(url.split('/').pop())]; accounts[who] = list.filter(id => !ids.includes(id)); }
                else return Response.json({ clips: list.map(card) });
                return Response.json({ ok: true });
            },
        });
    });
    it('sans compte, gardés sur l\'appareil', async () => {
        start([1], [], null);
        doc.cookie = '';
        await visit().toggleFavorite(card(2));
        same(local(), [2, 1]);
    });
    it('un cœur mis pendant une panne n\'est pas perdu, un clip retiré ailleurs ne revient pas', async () => {
        start([1, 2], [1]);
        down = true;
        await visit().toggleFavorite(card(3));
        await wait(20);
        same(local(), [3, 1, 2]);
        down = false;
        await show(visit());
        same([accounts.anna, local()], [[3, 1], [3, 1]]);
    });
    it('un clip retiré pendant une panne est retiré du compte ensuite', async () => {
        start([1, 2], [1, 2]);
        down = true;
        const page = visit();
        await page.toggleFavorite(card(1));
        await wait(20);
        down = false;
        await show(page);
        same([accounts.anna, local()], [[2], [2]]);
    });
    it('première connexion : les favoris de l\'appareil rejoignent le compte', async () => {
        start([7, 8], [1], null);
        await show(visit());
        same(accounts.anna, [7, 8, 1]);
    });
    it('un autre compte sur le même appareil ne reçoit pas l\'ancienne liste', async () => {
        start([1, 2], [1, 2]);
        doc.cookie = '';
        await visit().toggleFavorite(card(6));
        await wait(20);
        [doc.cookie, who, accounts.bob] = ['signed_in=1', 'bob', [9]];
        await show(visit());
        same([accounts.bob, accounts.anna], [[6, 9], [1, 2]]);
    });
});

describe('Liens partagés', () => {
    const read = (link: string) => readPlayerStart(Object.fromEntries(new URL(link, 'https://sakugaa.com').searchParams));
    it('l\'image, la boucle et la cadence reviennent telles quelles', () => {
        const start = { time: 1.234, loop: { from: 0.5, to: 2.25 }, fps: 23.976 };
        same(read(playerLink(12, start)), start);
        same(playerLink(12, {}), '/clips/12');
    });
    it('une adresse abîmée ouvre simplement le clip', () => same(read('/clips/12?t=abc&loop=5-2&fps=9999'), {}));
});

describe('Comptes', () => {
    it('noms et commentaires', () => {
        same([parseName('Sakuga_fan'), parseName('a'), parseName('<b>nope</b>')], ['Sakuga_fan', null, null]);
        same([parseComment('  hi  '), parseComment('   '), parseComment('x'.repeat(1_001))], ['hi', null, null]);
    });
    it('après la connexion, on revient sur le site et nulle part ailleurs', () => {
        same(['/clips/1', '//example.com', '/\\example.com', 'https://example.com'].map(path => LOCAL_PATH.test(path)), [true, false, false, false]);
    });
});
