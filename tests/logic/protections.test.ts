/** Ce qui garde le site debout : limites, envois trop gros, Sakugabooru en panne, clips retirés. */
import { after, before, describe, it } from 'node:test';
import { cleanVideo, prepareVideo } from '../../lib/post-video';
import { contactEmail, parseContact } from '../../lib/contact';
import { fetchWithRetry } from '../../lib/edge-cache';
import { readJson, readText } from '../../server/http';
import { isPage, withoutTracking } from '../../server/page-address';
import { tooFast, type PageLimits } from '../../server/page-limit';
import { removeClip, removedClips, restoreClip } from '../../server/removed';
import { fixture } from '../site/booru';
import { file, memoryDatabase, same, wait } from './tools';

const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0 Safari/537.36';
const page = (path: string) => new URL(path, 'https://sakugaa.com');

describe('Limite des pages', () => {
    const refusedOf100 = async (cf?: object) => {
        let used = 0;
        const limit = { limit: async () => ({ success: ++used <= 40 }) };
        let refused = 0;
        for (let i = 0; i < 100; i++) {
            const request = new Request(page(`/clips/${i}`), { headers: { 'user-agent': CHROME, 'cf-connecting-ip': '203.0.113.9' } });
            if (cf) Object.assign(request, { cf });
            if (await tooFast(request, { PAGE_LIMIT: limit, PREFETCH_LIMIT: limit } as unknown as PageLimits)) refused++;
        }
        return refused;
    };
    it('un visiteur trop rapide attend', async () => same(await refusedOf100(), 60));
    it('Google, vérifié par Cloudflare, passe toujours', async () => same(await refusedOf100({ verifiedBotCategory: 'Search Engine Crawler' }), 0));
    it('les pages, et elles seules, sont comptées', () => {
        same(['/', '/clips/12', '/anime/re.zero', '/api/hit', '/_next/static/a.js'].map(path => isPage(page(path))), [true, true, true, false, false]);
    });
    it('une même page partagée partout n\'est faite qu\'une fois', () => {
        const clean = (path: string) => { const { pathname, search } = withoutTracking(page(path)); return pathname + search; };
        same(clean('/clips/12?utm_source=x&compare=34&fbclid=z&with=5'), '/clips/12?compare=34&with=5');
        same(clean('/animations?search=fighting+-cgi&page=2'), '/animations?search=fighting+-cgi&page=2');
    });
});

describe('Envois trop gros', () => {
    const post = (body: BodyInit) => new Request(page('/api/hit'), { method: 'POST', headers: { 'content-type': 'application/json' }, body, duplex: 'half' } as RequestInit);
    it('la lecture s\'arrête à la limite', async () => {
        let read = 0;
        const body = new ReadableStream({ pull(controller) { if (read >= 60) return controller.close(); read++; controller.enqueue(new Uint8Array(1_000_000)); } }, { highWaterMark: 0 });
        same([await readText(post(body), 4_000), read], [null, 1]);
    });
    it('un envoi normal passe', async () => {
        same(await readJson(post('{"a":1}'), 100), { a: 1 });
        same(await readJson(post('{"a":"xxxxxxxxxxxx"}'), 10), null);
    });
});

describe('Sakugabooru en panne', () => {
    const real = globalThis.fetch;
    let answer = (_: string) => new Response('ok');
    let calls = 0;
    before(() => { globalThis.fetch = (async (url: string) => { calls++; await wait(5); return answer(url); }) as typeof fetch; });
    after(() => { globalThis.fetch = real; });
    const ask = (tags: string) => fetchWithRetry(`https://www.sakugabooru.com/post.json?tags=${tags}`);
    it('une seule erreur 503 ne se voit pas', async () => {
        let first = true;
        answer = () => { if (!first) return new Response('ok'); first = false; return new Response('', { status: 503 }); };
        same((await ask('one')).status, 200);
        const start = Date.now();
        same((await ask('two')).status, 200);
        same(Date.now() - start < 200, true, 'et personne d\'autre n\'attend');
    });
    it('en vraie panne, il n\'est plus bombardé ; les images passent toujours ; puis tout revient', async () => {
        answer = url => new Response('', { status: url.includes('/data/') ? 200 : 503 });
        await Promise.all(Array.from({ length: 8 }, (_, i) => ask(`down${i}`)));
        calls = 0;
        const next = await Promise.all(Array.from({ length: 50 }, (_, i) => ask(`more${i}`)));
        same([calls, next.every(({ status }) => status === 503)], [0, true], '50 demandes, aucun appel');
        same((await fetchWithRetry('https://www.sakugabooru.com/data/x.jpg')).status, 200, 'images');
        answer = () => new Response('ok');
        const start = Date.now();
        while ((await ask('back')).status !== 200 && Date.now() - start < 25_000) await wait(200);
        same((await ask('again')).status, 200, 'revenu tout seul en moins de 25 secondes');
    });
});

describe('Clips retirés à la demande de leur auteur', () => {
    const box = new Map<string, Response>();
    before(() => Object.assign(globalThis, { caches: { default: { match: async (key: string) => box.get(key)?.clone(), put: async (key: string, response: Response) => void box.set(key, response) } } }));
    const ctx = { waitUntil: (task: Promise<unknown>) => void task.catch(() => {}) };
    it('le clip et toutes ses copies disparaissent, celles des autres restent, et il peut revenir', async () => {
        const { db } = memoryDatabase();
        const others = `v3/${file(9)}.mp4.jpg`;
        const keys = new Set([...Array.from({ length: 1_200 }, (_, i) => `v3/${file(5)}.mp4@${i}.000.jpg`), others]);
        const store = {
            get: async () => null, put: async () => undefined,
            list: async ({ prefix }: { prefix: string }) => { const all = [...keys].filter(key => key.startsWith(prefix)); return { objects: all.slice(0, 1000).map(key => ({ key })), truncated: all.length > 1000 }; },
            delete: async (list: string[]) => list.forEach(key => keys.delete(key)),
        } as unknown as Parameters<typeof removeClip>[1];
        await removeClip(db, store, { id: 5, file: file(5), title: 'x' });
        same([...keys], [others]);
        same([...(await removedClips(db, ctx)).clips], [5]);
        await restoreClip(db, 5);
        same([...(await removedClips(db, ctx)).clips], []);
    });
});

describe('Contact et vidéos proposées', () => {
    it('un message sans adresse est accepté, une adresse fausse non', () => {
        same(parseContact({ message: ' hi ' }), { email: null, message: 'hi' });
        same([parseContact({ message: 'hi', email: 'nope' }), parseContact({ message: '' }), parseContact({ message: 'x'.repeat(5_001) }), parseContact(null)], [null, null, null, null]);
    });
    it('le texte reçu par mail ne peut pas devenir du code', () => {
        same(contactEmail({ email: null, message: '<img src=x onerror=alert(1)>' }).html.includes('<img'), false);
    });
    it('une vraie vidéo est acceptée, un faux fichier est refusé', async () => {
        const video = await prepareVideo(new Blob([fixture('finished.mp4')]));
        same(typeof video === 'object' && [video.width, video.height], [854, 480]);
        same(await prepareVideo(new Blob(['<script>alert(1)</script>'])), 'format');
        same(cleanVideo(new Uint8Array(100), 100), 'format');
    });
});
