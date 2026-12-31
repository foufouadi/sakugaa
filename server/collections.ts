/** Collections de favoris, et ce qu'un membre choisit de montrer. Tout est privé tant qu'il ne dit pas le contraire. */
import { COLLECTION_ID, MAX_COLLECTIONS, parseCollectionName, PUBLIC_CLIPS } from '../lib/collection-rules';
import { MAX_FAVORITES, NAME_PATTERN } from '../lib/account-rules';
import { rateLimitKey } from '../lib/rate-limit';
import { isRemoved } from '../lib/removed';
import { parseId } from './clip-card';
import { allowed, type Database, type ReadyEnv } from './env';
import { fail, json, readJson } from './http';
import { listLiked } from './likes';
import type { SessionUser } from './session';

let ready = false;
export async function prepareCollections(db: Database): Promise<void> {
    if (ready) return;
    await db.batch([
        db.prepare('CREATE TABLE IF NOT EXISTS collections (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, name TEXT NOT NULL, open INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL)'),
        db.prepare('CREATE INDEX IF NOT EXISTS collections_user ON collections(user_id, at)'),
        db.prepare('CREATE TABLE IF NOT EXISTS collection_clips (collection TEXT NOT NULL REFERENCES collections(id) ON DELETE CASCADE, clip_id INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (collection, clip_id)) WITHOUT ROWID'),
        db.prepare('CREATE TABLE IF NOT EXISTS shows (user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, favorites INTEGER NOT NULL DEFAULT 0, likes INTEGER NOT NULL DEFAULT 0)'),
    ]);
    ready = true;
}

/** Pour les statistiques : combien il y en a, et combien sont publiques. */
export async function collectionTotals(db: Database): Promise<{ total: number; open: number }> {
    await prepareCollections(db);
    return await db.prepare('SELECT count(*) AS total, coalesce(sum(open), 0) AS open FROM collections').first<{ total: number; open: number }>() ?? { total: 0, open: 0 };
}

const MEMBER = new RegExp(`^${NAME_PATTERN}$`);

const parseIds = (value: unknown) => (Array.isArray(value) ? value.slice(0, MAX_FAVORITES).map(parseId).filter(id => id !== null) : []);

async function readShows(db: Database, userId: string) {
    const row = await db.prepare('SELECT favorites, likes FROM shows WHERE user_id = ?').bind(userId).first<{ favorites: number; likes: number }>();
    return { favorites: row?.favorites === 1, likes: row?.likes === 1 };
}

/** Les collections du compte connecté. */
export async function collectionsResponse(request: Request, id: string | undefined, env: ReadyEnv, user: SessionUser): Promise<Response> {
    const { DB: db } = env;
    await prepareCollections(db);
    if (request.method === 'GET') {
        const [{ results }, shows] = await Promise.all([
            db.prepare(`SELECT c.id, c.name, c.open, (SELECT json_group_array(clip_id) FROM (SELECT clip_id FROM collection_clips WHERE collection = c.id ORDER BY at DESC)) AS clips
                FROM collections c WHERE c.user_id = ? ORDER BY c.at DESC`).bind(user.id).all<{ id: string; name: string; open: number; clips: string }>(),
            readShows(db, user.id),
        ]);
        return json({ collections: results.map(row => ({ ...row, open: row.open === 1, clips: JSON.parse(row.clips) as unknown })), shows });
    }
    if (id === 'shows' && request.method === 'PUT') {
        const body = await readJson(request, 1_000);
        const next = { ...await readShows(db, user.id) };
        for (const key of ['favorites', 'likes'] as const) if (typeof body?.[key] === 'boolean') next[key] = body[key];
        // Une page publique porte le nom de son auteur.
        if (!user.name && (next.favorites || next.likes)) return fail(400, 'name');
        await db.prepare('INSERT INTO shows (user_id, favorites, likes) VALUES (?, ?, ?) ON CONFLICT (user_id) DO UPDATE SET favorites = excluded.favorites, likes = excluded.likes')
            .bind(user.id, Number(next.favorites), Number(next.likes)).run();
        return json({ shows: next });
    }
    if (!id || !COLLECTION_ID.test(id)) return fail(400, 'invalid');
    if (request.method === 'DELETE') {
        await db.prepare('DELETE FROM collections WHERE id = ? AND user_id = ?').bind(id, user.id).run();
        return json({ ok: true });
    }
    if (request.method !== 'PUT') return fail(405, 'method');

    const body = await readJson(request, 200_000);
    if (!body) return fail(400, 'invalid');
    const name = body.name === undefined ? undefined : parseCollectionName(body.name);
    if (name === null) return fail(400, 'invalid');
    if (body.open === true && !user.name) return fail(400, 'name');
    const known = await db.prepare('SELECT user_id AS owner FROM collections WHERE id = ?').bind(id).first<{ owner: string }>();
    if (known && known.owner !== user.id) return fail(404, 'missing');
    if (!known) {
        if (!name) return fail(404, 'missing');
        const { meta } = await db.prepare('INSERT INTO collections (id, user_id, name, at) SELECT ?1, ?2, ?3, ?4 WHERE (SELECT COUNT(*) FROM collections WHERE user_id = ?2) < ?5')
            .bind(id, user.id, name, Date.now(), MAX_COLLECTIONS).run();
        if (!meta.changes) return fail(409, 'full');
    }
    const work = [];
    if (known && name) work.push(db.prepare('UPDATE collections SET name = ? WHERE id = ? AND user_id = ?').bind(name, id, user.id));
    if (typeof body.open === 'boolean') work.push(db.prepare('UPDATE collections SET open = ? WHERE id = ? AND user_id = ?').bind(Number(body.open), id, user.id));
    // « clips » : toute la liste, pour une collection faite sans compte. « add » et « remove » : un changement.
    if (Array.isArray(body.clips)) work.push(db.prepare('DELETE FROM collection_clips WHERE collection = ?').bind(id));
    else if (Array.isArray(body.remove)) work.push(db.prepare('DELETE FROM collection_clips WHERE collection = ? AND clip_id IN (SELECT value FROM json_each(?))').bind(id, JSON.stringify(parseIds(body.remove))));
    const added = parseIds(body.clips ?? body.add);
    if (added.length) work.push(db.prepare(`INSERT INTO collection_clips (collection, clip_id, at)
        SELECT ?1, f.clip_id, ?2 - j.key FROM json_each(?3) j JOIN favorites f ON f.user_id = ?4 AND f.clip_id = j.value WHERE true
        ON CONFLICT (collection, clip_id) DO NOTHING`).bind(id, Date.now(), JSON.stringify(added), user.id));
    if (work.length) await db.batch(work);
    return json({ ok: true });
}

/** Ce que tout le monde peut voir d'un membre : son profil, ou une de ses collections publiques. */
export async function peopleResponse(request: Request, [asked, id]: string[], env: ReadyEnv, ctx: object): Promise<Response> {
    if (request.method !== 'GET') return fail(405, 'method');
    if (!await allowed(env.ACCOUNT_LIMIT, `people:${rateLimitKey(request)}`)) return fail(429, 'slow');
    const { DB: db } = env;
    const name = MEMBER.test(asked ?? '') ? asked : null;
    if (!name || (id !== undefined && !COLLECTION_ID.test(id))) return fail(404, 'missing');
    await prepareCollections(db);
    const person = await db.prepare('SELECT u.id, u.name, a.id AS avatar FROM users u LEFT JOIN avatars a ON a.user_id = u.id WHERE u.name = ? AND u.banned = 0').bind(name).first<{ id: string; name: string; avatar: string | null }>();
    if (!person) return fail(404, 'missing');
    const who = { name: person.name, avatar: person.avatar };
    const clean = (rows: { id: number; clip: string }[]) => rows.filter(row => !isRemoved(ctx, row.id)).map(row => JSON.parse(row.clip) as { poster: string; explicit: boolean });

    if (id) {
        const collection = await db.prepare('SELECT name FROM collections WHERE id = ? AND user_id = ? AND open = 1').bind(id, person.id).first<{ name: string }>();
        // Privée ou inconnue : la même réponse.
        if (!collection) return fail(404, 'missing');
        const { results } = await db.prepare(`SELECT f.clip_id AS id, f.clip FROM collection_clips k JOIN favorites f ON f.user_id = ?1 AND f.clip_id = k.clip_id
            WHERE k.collection = ?2 ORDER BY k.at DESC LIMIT ?3`).bind(person.id, id, PUBLIC_CLIPS).all<{ id: number; clip: string }>();
        return json({ ...who, collection: collection.name, clips: clean(results) });
    }

    const shows = await readShows(db, person.id);
    const [collections, favorites, likes] = await Promise.all([
        db.prepare(`SELECT c.id, c.name, (SELECT COUNT(*) FROM collection_clips WHERE collection = c.id) AS count,
                (SELECT json_group_array(json(clip)) FROM (SELECT f.clip FROM collection_clips k JOIN favorites f ON f.user_id = c.user_id AND f.clip_id = k.clip_id WHERE k.collection = c.id ORDER BY k.at DESC LIMIT 1)) AS cover
            FROM collections c WHERE c.user_id = ? AND c.open = 1 ORDER BY c.at DESC`).bind(person.id).all<{ id: string; name: string; count: number; cover: string }>(),
        shows.favorites ? db.prepare('SELECT clip_id AS id, clip FROM favorites WHERE user_id = ? ORDER BY added_at DESC LIMIT ?').bind(person.id, PUBLIC_CLIPS).all<{ id: number; clip: string }>() : null,
        shows.likes ? listLiked(db, person.id, PUBLIC_CLIPS, ctx) : null,
    ]);
    return json({
        ...who,
        collections: collections.results.map(({ cover, ...row }) => ({ ...row, cover: (JSON.parse(cover) as { id: number }[]).find(clip => !isRemoved(ctx, clip.id)) ?? null })),
        favorites: favorites && clean(favorites.results),
        likes,
    });
}
