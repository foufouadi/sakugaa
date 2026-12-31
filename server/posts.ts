/**
 * Clips proposés par les visiteurs (règles : lib/posts.ts). Rien n'est visible avant que l'administrateur ne l'accepte.
 * Un envoi se fait en trois fois : les textes, la vidéo, puis l'image de la carte. Les fichiers sont dans R2, sous
 * « posts/ », avec un nom tiré au hasard : celui d'une vidéo n'entre dans la base qu'une fois la vidéo vérifiée.
 */
import { parseComment, parseLine } from '../lib/account-rules';
import type { FrameStore } from '../lib/frame-key';
import { PUBLISHED, type Posting } from '../lib/posting';
import { checkVideo, HEAD_BYTES } from '../lib/post-video';
import { FIRST_POST, isPostId, MAX_WAITING, POST_IMAGE_MAX_BYTES, POST_IMAGE_SIZE, POST_MAX_ANIMATORS, POST_MAX_BYTES, parseClipLink, POST_TEXTS, REFUSALS, type PostStatus } from '../lib/posts';
import { withinBudget } from './day-budget';
import { allowed, siteOrigin, type AccountEnv, type Database, type ReadyEnv } from './env';
import { fail, json, readJson } from './http';
import { jpegSize, readJpeg } from './jpeg';
import { keptList, orNone, type Context } from './kept';
import { prepareCollections } from './collections';
import { LIKED_TABLE, LIKES_TABLE, prepareLikes } from './likes';
import { currentUser, now, type SessionUser } from './session';

const PREFIX = 'posts/';
const FILE = /^([a-f0-9]{32})\.(mp4|jpg)$/;
const MAX_TEXTS = 8_000;
/** Clips en attente au plus, tous visiteurs réunis. */
const MAX_QUEUE = 40;
/** Place de tous les fichiers : Cloudflare en offre 10 Go, puis demande 1,5 centime par Go et par mois. */
const MAX_STORED = 20e9;
const LISTED = 30;
/** Envoi jamais terminé, réponse négative, et clip en attente d'un compte bloqué : effacés après ce temps. */
const DRAFT_SECONDS = 3 * 3_600;
const REFUSED_SECONDS = 30 * 86_400;
/** Un fichier que la base ne connaît pas est peut-être en train d'arriver. */
const ORPHAN_MS = 3_600_000;

/** Créées au premier besoin. « changed_at » : dernière décision ou correction de l'administrateur. */
let ready = false;
async function prepare(db: Database): Promise<void> {
    if (ready) return;
    await db.batch([
        db.prepare(`CREATE TABLE IF NOT EXISTS posts (id INTEGER PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            status TEXT NOT NULL, title TEXT NOT NULL, animators TEXT NOT NULL, source TEXT NOT NULL, size INTEGER NOT NULL,
            file TEXT UNIQUE, hash TEXT, width INTEGER, height INTEGER, seconds REAL, reason TEXT, created_at INTEGER NOT NULL,
            decided_at INTEGER, changed_at INTEGER, seen INTEGER NOT NULL DEFAULT 1, note TEXT NOT NULL DEFAULT '', parent INTEGER)`),
        db.prepare(LIKES_TABLE),
        db.prepare(LIKED_TABLE),
        db.prepare('CREATE INDEX IF NOT EXISTS posts_status ON posts (status, decided_at)'),
        db.prepare('CREATE INDEX IF NOT EXISTS posts_user ON posts (user_id)'),
        db.prepare('CREATE TABLE IF NOT EXISTS settings (name TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID'),
    ]);
    await prepareCollections(db);
    // Ajoutées après coup : une table plus ancienne ne les a pas.
    const { results } = await db.prepare('PRAGMA table_info(posts)').all<{ name: string }>();
    for (const [name, type] of [['note', "TEXT NOT NULL DEFAULT ''"], ['parent', 'INTEGER']] as const) {
        if (results.some(column => column.name === name)) continue;
        await db.prepare(`ALTER TABLE posts ADD COLUMN ${name} ${type}`).run().catch((error: unknown) => {
            // Une autre demande vient de le faire.
            if (!/duplicate column/i.test(String(error))) throw error;
        });
    }
    ready = true;
}

const kept = keptList<{ open: string | null; count: number; sum: number | null; at: number | null }, Posting>({
    key: 'https://sakugaa.com/__posting',
    name: 'Clips des visiteurs',
    // La somme des numéros et la dernière modification : une autre liste de clips donne toujours une autre version.
    read: db => orNone(db.prepare(`SELECT (SELECT value FROM settings WHERE name = 'posting') AS open, COUNT(*) AS count, SUM(p.id) AS sum, MAX(p.changed_at) AS at ${PUBLISHED}`)
        .all<{ open: string | null; count: number; sum: number | null; at: number | null }>().then(({ results }) => results)),
    toList: ([row]) => ({ open: row?.open === 'open', count: row?.count ?? 0, version: `-${row?.open ?? 'close'}-${row?.sum ?? 0}-${row?.at ?? 0}` }),
});
export const currentPosting = kept.current;

/** Fichiers publiés demandés à l'instant, avec leur poids : une vidéo est lue en plusieurs morceaux. */
const recent = new Map<string, { size: number; until: number }>();
const RECENT_MS = 60_000;

const names = (file: string) => [`${PREFIX}${file}.mp4`, `${PREFIX}${file}.jpg`];
/** Au pire, le grand ménage les effacera (cleanPosts). */
async function deleteFiles(env: ReadyEnv, files: (string | null)[]): Promise<void> {
    const gone = files.filter(file => file !== null);
    for (const file of gone) recent.delete(file);
    if (gone.length) await env.FRAMES?.delete(gone.flatMap(names)).catch(() => console.error('Clips des visiteurs : fichiers non effacés'));
}
/** Ce que les autres visiteurs ont laissé sur ces clips. */
const forget = (db: Database, ids: number[]) => ['comments', 'favorites', 'clip_likes', 'liked_clips', 'collection_clips'].map(table =>
    db.prepare(`DELETE FROM ${table} WHERE clip_id IN (SELECT value FROM json_each(?))`).bind(JSON.stringify(ids)));

const newFile = () => [...crypto.getRandomValues(new Uint8Array(16))].map(byte => byte.toString(16).padStart(2, '0')).join('');
const newId = () => FIRST_POST + crypto.getRandomValues(new Uint32Array(1))[0]! % 100_000_000;

function parseTexts(body: Record<string, unknown> | null) {
    const [title, animators, source] = (['title', 'animators', 'source'] as const).map(name => parseLine(body?.[name], POST_TEXTS[name]));
    if (!title || typeof animators !== 'string' || typeof source !== 'string') return null;
    // Chaque nom est cherché sur Sakugabooru quand la page se prépare : une seule fois, et pas trop.
    const people = new Set(animators.split(',').map(name => name.trim()).filter(name => name && !/^unknown( animator)?$/i.test(name)));
    const said = typeof body?.note === 'string' && body.note.trim() ? parseComment(body.note) : '';
    const link = typeof body?.parent === 'string' ? body.parent.trim() : '';
    const parent = link ? parseClipLink(link) : null;
    if (people.size > POST_MAX_ANIMATORS || said === null || said.length > POST_TEXTS.note || (link && !parent)) return null;
    return { title, animators: [...people].join(', '), source, note: said, parent };
}

/* --- Le visiteur --- */

async function createPost(request: Request, env: ReadyEnv, user: SessionUser): Promise<Response> {
    const body = await readJson(request, MAX_TEXTS);
    const texts = parseTexts(body);
    const size = Number(body?.size);
    // L'animateur et l'origine sont demandés à l'envoi ; l'administrateur, lui, peut les laisser vides.
    if (!texts || !texts.source || (!texts.animators && body?.unknown !== true) || !Number.isInteger(size) || size <= 0 || size > POST_MAX_BYTES) return fail(400, 'invalid');
    if (!await allowed(env.COMMENT_LIMIT, `post:${user.id}`)) return fail(429, 'slow');
    const { results: drafts } = await env.DB.prepare("SELECT file FROM posts WHERE user_id = ? AND status = 'draft'").bind(user.id).all<{ file: string | null }>();
    const used = await env.DB.prepare(`SELECT COUNT(iif(status = 'waiting' AND user_id = ?, 1, NULL)) AS mine, COUNT(iif(status = 'waiting' AND user_id NOT IN (SELECT id FROM users WHERE banned = 1), 1, NULL)) AS waiting,
        COALESCE(SUM(size), 0) AS stored FROM posts WHERE file IS NOT NULL`).bind(user.id).first<{ mine: number; waiting: number; stored: number }>();
    if (used && used.mine >= MAX_WAITING) return fail(409, 'waiting');
    if (used && (used.waiting >= MAX_QUEUE || used.stored + size > MAX_STORED)) return fail(503, 'full');
    if (!user.admin && !await withinBudget(request, env, 'post')) return fail(429, 'today');

    // Un envoi abandonné est remplacé.
    const id = newId();
    await env.DB.batch([
        env.DB.prepare("DELETE FROM posts WHERE user_id = ? AND status = 'draft'").bind(user.id),
        env.DB.prepare("INSERT INTO posts (id, user_id, status, title, animators, source, size, created_at, note, parent) VALUES (?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?)")
            .bind(id, user.id, texts.title, texts.animators, texts.source, size, now(), texts.note, texts.parent),
    ]);
    await deleteFiles(env, drafts.map(draft => draft.file));
    return json({ id }, 201);
}

async function receiveVideo(request: Request, id: number, env: ReadyEnv, user: SessionUser): Promise<Response> {
    const store = env.FRAMES;
    const draft = await env.DB.prepare("SELECT size FROM posts WHERE id = ? AND user_id = ? AND status = 'draft' AND file IS NULL").bind(id, user.id).first<{ size: number }>();
    if (!draft || !store) return fail(404, 'missing');
    // Le poids annoncé, vérifié avant de lire quoi que ce soit.
    if (request.headers.get('content-type') !== 'video/mp4' || Number(request.headers.get('content-length')) !== draft.size || !request.body) return fail(400, 'invalid');

    const file = newFile();
    const [name = ''] = names(file);
    const stored = await store.put(name, request.body, { httpMetadata: { contentType: 'video/mp4' } });
    const head = stored.size === draft.size ? await store.get(name, { range: { offset: 0, length: Math.min(HEAD_BYTES, draft.size) } }) : null;
    const video = head && checkVideo(new Uint8Array(await head.arrayBuffer()), draft.size);
    let problem = 'format';
    if (video) {
        const same = await env.DB.prepare('SELECT 1 FROM posts WHERE hash = ? AND id <> ?').bind(stored.etag, id).first();
        const { meta } = same ? { meta: { changes: 0 } } : await env.DB.prepare(`UPDATE posts SET file = ?, hash = ?, width = ?, height = ?, seconds = ?
            WHERE id = ? AND user_id = ? AND status = 'draft' AND file IS NULL`).bind(file, stored.etag, video.width, video.height, video.seconds, id, user.id).run();
        if (meta.changes) return json({ ok: true });
        problem = same ? 'known' : 'missing';
    }
    // Il faut tout recommencer : les envois du jour restent comptés.
    await Promise.all([deleteFiles(env, [file]), env.DB.prepare("DELETE FROM posts WHERE id = ? AND user_id = ? AND status = 'draft' AND file IS NULL").bind(id, user.id).run()]);
    return fail(400, problem);
}

/** L'image de la carte, ou null si elle est refusée. */
async function readImage(request: Request): Promise<Uint8Array<ArrayBuffer> | null> {
    const bytes = await readJpeg(request, POST_IMAGE_MAX_BYTES);
    const size = bytes && jpegSize(bytes);
    return size && size.width && size.height && Math.max(size.width, size.height) <= POST_IMAGE_SIZE ? bytes : null;
}
const saveImage = (store: FrameStore, file: string, bytes: Uint8Array<ArrayBuffer>) => store.put(names(file)[1]!, bytes, { httpMetadata: { contentType: 'image/jpeg' } });

/** Dernière étape : le clip attend la réponse de l'administrateur. */
async function finishPost(request: Request, id: number, env: ReadyEnv, user: SessionUser, ctx: Context): Promise<Response> {
    const draft = await env.DB.prepare("SELECT file FROM posts WHERE id = ? AND user_id = ? AND status = 'draft' AND file IS NOT NULL").bind(id, user.id).first<{ file: string }>();
    if (!draft || !env.FRAMES) return fail(404, 'missing');
    const image = await readImage(request);
    if (!image) return fail(400, 'image');
    await saveImage(env.FRAMES, draft.file, image);
    const { meta } = await env.DB.prepare(`UPDATE posts SET status = 'waiting', created_at = ?1 WHERE id = ?2 AND status = 'draft'
        AND (SELECT COUNT(*) FROM posts WHERE user_id = ?3 AND status = 'waiting') < ?4`).bind(now(), id, user.id, MAX_WAITING).run();
    if (!meta.changes) return fail(409, 'waiting');
    // Sans les textes du visiteur : rien de piégé n'arrive dans la boîte.
    if (!user.admin && env.EMAIL && env.CONTACT_EMAIL) {
        ctx.waitUntil(env.EMAIL.send({
            to: env.CONTACT_EMAIL,
            from: { email: 'contact@sakugaa.com', name: 'Sakugaa' },
            subject: `[Sakugaa] Nouveau clip à valider de ${user.name}`,
            text: `${user.name} propose un clip. Il n'est visible par personne d'autre tant que tu ne l'as pas accepté.\n\nLe regarder et répondre : ${siteOrigin(env)}/admin#clips`,
        }).catch(() => console.error('Clip proposé : e-mail non envoyé')));
    }
    return json({ ok: true });
}

async function listMine(env: ReadyEnv, user: SessionUser): Promise<Response> {
    const { results } = await env.DB.prepare(`SELECT id, status, title, animators, file, reason, seen FROM posts WHERE user_id = ? AND status <> 'draft'
        ORDER BY COALESCE(decided_at, created_at) DESC LIMIT 100`).bind(user.id).all<{ seen: number }>();
    return json({ posts: results.map(row => ({ ...row, seen: row.seen === 1 })) });
}

/** L'auteur retire son clip, publié ou non. */
async function withdraw(id: number, env: ReadyEnv, user: SessionUser): Promise<Response> {
    const post = await env.DB.prepare('SELECT file FROM posts WHERE id = ? AND user_id = ?').bind(id, user.id).first<{ file: string | null }>();
    if (!post) return fail(404, 'missing');
    await env.DB.batch([env.DB.prepare('DELETE FROM posts WHERE id = ? AND user_id = ?').bind(id, user.id), ...forget(env.DB, [id])]);
    await Promise.all([deleteFiles(env, [post.file]), kept.refresh(env.DB)]);
    return json({ ok: true });
}

const parsePost = (value: string | undefined) => (value && isPostId(value) ? Number(value) : null);

/** `open` : tout le monde peut proposer un clip en ce moment. */
export async function postsResponse(request: Request, [first, step]: string[], env: ReadyEnv, user: SessionUser, open: boolean, ctx: Context): Promise<Response> {
    await prepare(env.DB);
    if (request.method === 'GET' && !first) return listMine(env, user);
    if (request.method === 'POST' && first === 'seen') {
        await env.DB.prepare('UPDATE posts SET seen = 1 WHERE user_id = ? AND seen = 0').bind(user.id).run();
        return json({ ok: true });
    }
    const id = parsePost(first);
    if (request.method === 'DELETE' && id && !step) return withdraw(id, env, user);
    if (!user.name) return fail(403, 'name');
    if (!open && !user.admin) return fail(403, 'closed');
    if (request.method === 'POST' && !first) return createPost(request, env, user);
    if (request.method === 'PUT' && id && step === 'video') return receiveVideo(request, id, env, user);
    if (request.method === 'PUT' && id && step === 'image') return finishPost(request, id, env, user, ctx);
    return fail(404, 'missing');
}

/** Réponses de l'administrateur que ce visiteur n'a pas encore vues. */
export const unseenAnswers = (db: Database, userId: string) =>
    orNone(db.prepare('SELECT COUNT(*) AS unseen FROM posts WHERE user_id = ? AND seen = 0').bind(userId).all<{ unseen: number }>().then(({ results }) => results))
        .then(([row]) => row?.unseen ?? 0);

/** Avant de supprimer un compte : ses clips et leurs fichiers partent avec lui. */
export async function removePostsOf(env: ReadyEnv, userId: string): Promise<void> {
    const posts = await orNone(env.DB.prepare('SELECT id, file FROM posts WHERE user_id = ?').bind(userId).all<{ id: number; file: string | null }>().then(({ results }) => results));
    if (!posts.length) return;
    await prepareLikes(env.DB);
    await env.DB.batch([env.DB.prepare('DELETE FROM posts WHERE user_id = ?').bind(userId), ...forget(env.DB, posts.map(post => post.id))]);
    await Promise.all([deleteFiles(env, posts.map(post => post.file)), kept.refresh(env.DB)]);
}

export const isPublished = (db: Database, id: number) => orNone(db.prepare(`SELECT 1 AS found ${PUBLISHED} AND p.id = ?`).bind(id).all().then(({ results }) => results)).then(rows => rows.length > 0);

/* --- Les fichiers --- */

/** Publié : pour tout le monde. Sinon, seulement pour son auteur et l'administrateur. */
export async function servePostFile(request: Request, name: string, env: ReadyEnv): Promise<Response> {
    const missing = () => new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
    const [, file, type] = FILE.exec(name) ?? [];
    if (!file || !env.FRAMES) return missing();
    const seen = recent.get(file);
    let shown = seen !== undefined && seen.until > Date.now();
    let size = seen?.size ?? 0;
    if (!shown) {
        const [post] = await orNone(env.DB.prepare('SELECT p.user_id AS author, p.status, p.size, u.banned FROM posts p JOIN users u ON u.id = p.user_id WHERE p.file = ?')
            .bind(file).all<{ author: string; status: string; size: number; banned: number }>().then(({ results }) => results));
        if (!post) return missing();
        size = post.size;
        shown = post.status === 'published' && !post.banned;
        if (shown) {
            if (recent.size > 500) recent.clear();
            recent.set(file, { size, until: Date.now() + RECENT_MS });
        } else {
            const user = await currentUser(request, env);
            if (!user || (!user.admin && user.id !== post.author)) return missing();
        }
    }
    const headers = new Headers({
        // Type imposé : le fichier ne peut pas être lu comme une page web.
        'Content-Type': type === 'mp4' ? 'video/mp4' : 'image/jpeg',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; sandbox",
        'Cache-Control': shown ? 'public, max-age=3600' : 'private, no-store',
    });
    if (type === 'jpg') {
        const image = await env.FRAMES.get(`${PREFIX}${name}`);
        return image ? new Response(image.body, { headers }) : missing();
    }
    // Safari ne lit une vidéo que par morceaux.
    const [, first, last] = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get('range') ?? '') ?? [];
    const [from, to] = [Number(first ?? 0), Math.min(last ? Number(last) : Infinity, size - 1)];
    headers.set('Accept-Ranges', 'bytes');
    if (from > to) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
    const video = await env.FRAMES.get(`${PREFIX}${name}`, { range: { offset: from, length: to - from + 1 } });
    if (!video) return missing();
    headers.set('Content-Length', String(to - from + 1));
    if (first) headers.set('Content-Range', `bytes ${from}-${to}/${size}`);
    return new Response(video.body, { status: first ? 206 : 200, headers });
}

/* --- L'administrateur --- */

export interface PostRow {
    id: number; status: PostStatus; title: string; animators: string; source: string; file: string; size: number;
    width: number; height: number; seconds: number; createdAt: number; decidedAt: number | null; name: string; userId: string; note: string; parent: number | null;
}
export interface PostList { open: boolean; stored: number; waiting: PostRow[]; published: PostRow[]; count: number }

async function listAll(env: ReadyEnv, before: number): Promise<PostList> {
    const rows = (where: string, ...values: unknown[]) => env.DB.prepare(`SELECT p.id, p.status, p.title, p.animators, p.source, p.file, p.size, p.width, p.height, p.seconds, p.note, p.parent,
        p.created_at AS createdAt, p.decided_at AS decidedAt, u.name, u.id AS userId FROM posts p JOIN users u ON u.id = p.user_id WHERE u.banned = 0 AND ${where}`).bind(...values).all<PostRow>();
    const [waiting, published, total, posting] = await Promise.all([
        rows("p.status = 'waiting' ORDER BY p.created_at LIMIT ?", MAX_QUEUE),
        rows("p.status = 'published' AND p.decided_at < ? ORDER BY p.decided_at DESC, p.id DESC LIMIT ?", before, LISTED),
        env.DB.prepare('SELECT COALESCE(SUM(size), 0) AS stored FROM posts WHERE file IS NOT NULL').first<{ stored: number }>(),
        env.DB.prepare(`SELECT (SELECT value FROM settings WHERE name = 'posting') AS open, COUNT(*) AS count ${PUBLISHED}`).first<{ open: string | null; count: number }>(),
    ]);
    return { open: posting?.open === 'open', stored: total?.stored ?? 0, waiting: waiting.results, published: published.results, count: posting?.count ?? 0 };
}

/** Le clip quitte le site : l'auteur garde la réponse sous les yeux un mois, sans les fichiers. */
async function refuse(id: number, reason: unknown, env: ReadyEnv): Promise<boolean> {
    if (typeof reason !== 'string' || !Object.hasOwn(REFUSALS, reason)) return false;
    const post = await env.DB.prepare("SELECT file FROM posts WHERE id = ? AND status IN ('waiting', 'published')").bind(id).first<{ file: string }>();
    if (!post) return false;
    await env.DB.batch([
        env.DB.prepare("UPDATE posts SET status = 'refused', reason = ?1, file = NULL, decided_at = ?2, changed_at = ?2, seen = 0 WHERE id = ?3").bind(reason, now(), id),
        ...forget(env.DB, [id]),
    ]);
    await deleteFiles(env, [post.file]);
    return true;
}

export async function moderatePosts(request: Request, first: string | undefined, action: string | undefined, env: ReadyEnv): Promise<Response> {
    await prepare(env.DB);
    if (request.method === 'GET') return json(await listAll(env, Number(new URL(request.url).searchParams.get('before')) || Number.MAX_SAFE_INTEGER));
    if (request.method === 'POST' && (first === 'open' || first === 'close')) {
        await env.DB.prepare("INSERT OR REPLACE INTO settings (name, value) VALUES ('posting', ?)").bind(first).run();
        await kept.refresh(env.DB);
        return json({ ok: true });
    }
    const id = parsePost(first);
    if (!id) return fail(400, 'invalid');
    if (request.method === 'PUT' && action === 'image') {
        // Seulement avant la publication : ensuite, les navigateurs gardent l'image.
        const [post, image] = [await env.DB.prepare("SELECT file FROM posts WHERE id = ? AND status = 'waiting'").bind(id).first<{ file: string }>(), await readImage(request)];
        if (!post || !image || !env.FRAMES) return fail(400, 'image');
        await saveImage(env.FRAMES, post.file, image);
        return json({ ok: true });
    }
    if (request.method !== 'POST') return fail(405, 'method');
    const body = await readJson(request, MAX_TEXTS);
    if (action === 'refuse') {
        if (!await refuse(id, body?.reason, env)) return fail(404, 'missing');
    } else if (action === 'publish' || action === 'edit') {
        const texts = parseTexts(body);
        if (!texts) return fail(400, 'invalid');
        const { meta } = await env.DB.prepare(`UPDATE posts SET title = ?1, animators = ?2, source = ?3, note = ?7, parent = NULLIF(?8, id), changed_at = ?4${action === 'publish' ? ", status = 'published', decided_at = ?4, seen = 0" : ''}
            WHERE id = ?5 AND status = ?6`).bind(texts.title, texts.animators, texts.source, now(), id, action === 'publish' ? 'waiting' : 'published', texts.note, texts.parent).run();
        if (!meta.changes) return fail(404, 'missing');
    } else {
        return fail(404, 'missing');
    }
    await kept.refresh(env.DB);
    return json({ ok: true });
}

/** Toutes les 15 minutes (voir worker.ts) : ce qui n'a plus de raison de rester, puis les fichiers que la base ne connaît pas. */
export async function cleanPosts({ DB: db, FRAMES: store }: AccountEnv): Promise<void> {
    if (!db || !store) return;
    const old = db.prepare(`DELETE FROM posts WHERE (status = 'draft' AND created_at < ?1) OR (status = 'refused' AND decided_at < ?2)
        OR (status = 'waiting' AND created_at < ?2 AND user_id IN (SELECT id FROM users WHERE banned = 1))`).bind(now() - DRAFT_SECONDS, now() - REFUSED_SECONDS);
    if (!await old.run().catch((error: unknown) => { if (!/no such table/i.test(String(error))) throw error; })) return;
    for (let cursor: string | undefined, more = true; more;) {
        const page = await store.list({ prefix: PREFIX, ...(cursor && { cursor }) });
        const settled = page.objects.filter(object => object.uploaded.getTime() < Date.now() - ORPHAN_MS).map(object => object.key);
        const files = [...new Set(settled.map(key => key.slice(PREFIX.length, PREFIX.length + 32)))];
        const { results } = await db.prepare('SELECT file FROM posts WHERE file IN (SELECT value FROM json_each(?))').bind(JSON.stringify(files)).all<{ file: string }>();
        const known = new Set(results.map(row => row.file));
        const orphans = settled.filter(key => !known.has(key.slice(PREFIX.length, PREFIX.length + 32)));
        if (orphans.length) await store.delete(orphans);
        cursor = page.cursor;
        more = page.truncated && Boolean(cursor);
    }
}
