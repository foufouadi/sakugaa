/** Une copie complète du site sur cet ordinateur : le vrai Worker, le moteur de Cloudflare, une base vide, un faux Sakugabooru. */
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { appendFileSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createServer as createSocket, type AddressInfo } from 'node:net';
import { join } from 'node:path';
import { animeClip, booru, fixture, LAST_SEASON, SEASONS, seasonClip, searches } from './booru';

export const ROOT = join(__dirname, '..', '..');
/** Dossier de travail, jamais envoyé sur GitHub. */
export const WORK = join(ROOT, '.test-site');
export const BUNDLE = join(WORK, 'worker');
/** Comptes déjà connectés, avec leur cookie de session. */
export const SESSIONS = { visitor: 'visitor-token', admin: 'admin-token' } as const;

// miniflare est livré avec wrangler.
const { Miniflare, kCurrentWorker, convertV4MiniflareOptions } = createRequire(require.resolve('wrangler/package.json'))('miniflare');

/** Studios déjà acceptés au départ. Le dernier n'a aucun clip visible. */
const STUDIOS: [clip: number, studio: string, work: string][] = [
    [seasonClip(1), 'wit_studio', `${SEASONS} season:1`], [seasonClip(2), 'wit_studio', `${SEASONS} season:2`], [seasonClip(3), 'wit_studio', `${SEASONS} season:3`],
    [seasonClip(4), 'mappa', LAST_SEASON], [400_007, 'mappa', 'chainsaw_man'], [animeClip('cowboy_bebop'), 'sunrise', 'cowboy_bebop'], [499_999, 'nowhere_studio', 'nothing_at_all'],
];

const freePort = () => new Promise<number>((done, failed) => {
    const socket = createSocket();
    socket.once('error', failed);
    socket.listen(0, '127.0.0.1', () => { const { port } = socket.address() as AddressInfo; socket.close(() => done(port)); });
});

export async function startSite(): Promise<{ port: number; tools: number; stop: () => Promise<void> }> {
    const config = JSON.parse(readFileSync(join(ROOT, 'wrangler.jsonc'), 'utf8').replace(/^\s*\/\/.*$/gm, ''));
    const port = await freePort();
    // Sakugabooru, l'outil vidéo et les e-mails de Cloudflare sont imités, tout le reste est coupé.
    const mails: unknown[] = [];
    const outside = createServer(async (request, response) => {
        const url = new URL(request.url ?? '/', `http://${request.headers.host}`);
        if (url.hostname === 'mail') mails.push(JSON.parse(Buffer.concat(await request.toArray() as Buffer[]).toString()));
        const answer = url.hostname === 'mail' ? new Response('ok') : url.hostname === 'media' ? (url.searchParams.get('mode') === 'video'
            ? new Response(fixture('other.mp4'), { headers: { 'content-type': 'video/mp4' } })
            : new Response(fixture('frame.jpg'), { headers: { 'content-type': 'image/jpeg' } }))
            : /(^|\.)sakugabooru\.com$/.test(url.hostname) ? booru(url, request.headers.range ?? null) : new Response('Offline', { status: 599 });
        response.writeHead(answer.status, Object.fromEntries(answer.headers));
        response.end(Buffer.from(await answer.arrayBuffer()));
    });
    outside.keepAliveTimeout = 0;
    await new Promise<void>(done => outside.listen(0, '127.0.0.1', done));
    const modules = [
        { type: 'ESModule', path: join(ROOT, 'entry.mjs'), contents: readFileSync(join(__dirname, 'entry.mjs'), 'utf8') },
        ...readdirSync(BUNDLE).filter(file => /\.(js|wasm|bin)$/.test(file)).map(file => (file.endsWith('.js')
            ? { type: 'ESModule', path: join(ROOT, file), contents: readFileSync(join(BUNDLE, file), 'utf8') }
            : { type: file.endsWith('.wasm') ? 'CompiledWasm' : 'Data', path: join(ROOT, file), contents: readFileSync(join(BUNDLE, file)) })),
    ];
    const log = join(WORK, 'site.log');
    writeFileSync(log, '');
    const site = new Miniflare(convertV4MiniflareOptions({ port, host: '127.0.0.1', handleStructuredLogs: ({ message }: { message: string }) => appendFileSync(log, `${message}\n`), workers: [{
        name: 'sakugaa', modulesRoot: ROOT, modules,
        compatibilityDate: config.compatibility_date, compatibilityFlags: config.compatibility_flags,
        // Aucun vrai secret : des valeurs inventées, qui ne servent qu'ici.
        bindings: { ...config.vars, SITE_ORIGIN: `http://localhost:${port}`, GOOGLE_CLIENT_ID: 'local', GOOGLE_CLIENT_SECRET: 'local', ACCOUNT_KEY: 'local-key-only-used-by-the-tests-0000', ADMIN_ID: 'admin', CONTACT_EMAIL: 'owner@example.com' },
        d1Databases: { DB: 'db' }, r2Buckets: { FRAMES: 'frames' }, versionMetadata: 'VERSION',
        images: { binding: config.images.binding },
        analyticsEngineDatasets: { ANALYTICS: { dataset: 'sakugaa' } },
        ratelimits: Object.fromEntries(config.ratelimits.map((limit: { name: string; namespace_id: string; simple: object }) => [limit.name, { namespace_id: limit.namespace_id, simple: limit.simple }])),
        serviceBindings: { WORKER_SELF_REFERENCE: kCurrentWorker, OUTSIDE: 'outside' },
        assets: { directory: join(ROOT, '.open-next', 'assets'), binding: 'ASSETS', routerConfig: { has_user_worker: true } },
        // Rien ne sort de l'ordinateur : tout ce que le site demande ailleurs arrive au petit serveur ci-dessus.
        outboundService: 'outside',
    }, {
        name: 'outside', modules: true, compatibilityDate: config.compatibility_date,
        script: 'export default { fetch: (request, env) => env.SERVER.fetch(request) }',
        serviceBindings: { SERVER: { external: { address: `127.0.0.1:${(outside.address() as AddressInfo).port}`, http: {} } } },
    }] }));
    await site.ready;

    const db = await site.getD1Database('DB', 'sakugaa');
    for (const file of readdirSync(join(ROOT, 'migrations')).sort()) {
        const statements = readFileSync(join(ROOT, 'migrations', file), 'utf8').replace(/--.*$/gm, '').split(';').map(line => line.trim()).filter(Boolean);
        for (const statement of statements) await db.prepare(statement).run();
    }
    const now = Math.floor(Date.now() / 1000);
    for (const [id, token] of Object.entries(SESSIONS)) {
        await db.prepare('INSERT INTO users (id, google_key, name, created_at) VALUES (?, ?, ?, ?)').bind(id, `google-${id}`, `${id}_test`, now).run();
        await db.prepare('INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)').bind(createHash('sha256').update(token).digest('base64url'), id, now, now + 864_000).run();
    }

    // Le site crée sa table au premier appel, puis relit la liste quand le propriétaire en accepte un.
    const address = `http://127.0.0.1:${port}`;
    await fetch(`${address}/api/tags?clip=1`);
    for (const [i, [clip, studio, work]] of STUDIOS.entries()) await db.prepare("INSERT INTO clip_tags (clip, tag, kind, status, series, title, image, created_at, decided_at) VALUES (?, ?, 'studio', ?, ?, '', '', ?, ?)").bind(clip, studio, i ? 'accepted' : 'waiting', work, now, i ? now : null).run();
    const [clip, tag, work] = STUDIOS[0]!;
    const accepted = await fetch(`${address}/api/admin/tags/accept`, { method: 'POST', headers: { cookie: `__Host-session=${SESSIONS.admin}`, origin: `http://localhost:${port}`, 'content-type': 'application/json' }, body: JSON.stringify({ clip, tags: [{ tag, name: tag, kind: 'studio', work }] }) });
    if (!accepted.ok) throw new Error(`Studios des essais : ${accepted.status} ${await accepted.text()}`);

    // Pour les essais seulement : lire la base, les e-mails envoyés, et ce que le site a demandé à Sakugabooru.
    const tools = createServer(async (request, response) => {
        const url = new URL(request.url ?? '/', 'http://localhost');
        try {
            const answer = url.pathname === '/sql' ? (await db.prepare(url.searchParams.get('q') ?? '').all()).results : url.pathname === '/mails' ? mails : searches;
            response.end(JSON.stringify(answer));
        } catch (error) { response.statusCode = 500; response.end(String(error)); }
    });
    await new Promise<void>(done => tools.listen(0, '127.0.0.1', done));
    return {
        port, tools: (tools.address() as AddressInfo).port,
        stop: async () => { await site.dispose(); for (const server of [tools, outside]) { server.closeAllConnections(); server.close(); } },
    };
}
