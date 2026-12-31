/**
 * Likes des clips, avec ou sans compte : un par compte, sinon un par connexion. Rien à voir avec les favoris, que chacun
 * garde pour soi. Pour un clip posté sur le site, c'est aussi sa note ; ceux de Sakugabooru ont déjà la leur.
 */
import { isPostId } from '../lib/posts';
import { rateLimitKey } from '../lib/rate-limit';
import { hmac } from './crypto';
import { withinBudget } from './day-budget';
import { allowed, isReady, type AccountEnv, type Database } from './env';
import { fail, json } from './http';
import { isPublished } from './posts';
import { currentUser, now } from './session';

export const LIKES_PATH = /^\/api\/likes\/([1-9]\d{0,8})$/;
/** « who » : le compte, sinon une empreinte de la connexion, différente pour chaque clip. */
export const LIKES_TABLE = `CREATE TABLE IF NOT EXISTS clip_likes (clip_id INTEGER NOT NULL, who TEXT NOT NULL,
    user_id TEXT REFERENCES users(id) ON DELETE CASCADE, at INTEGER NOT NULL, PRIMARY KEY (clip_id, who)) WITHOUT ROWID`;

let ready = false;
export async function prepareLikes(db: Database): Promise<void> {
    if (ready) return;
    await db.prepare(LIKES_TABLE).run();
    ready = true;
}

export interface LikeStats { given: number; members: number; total: number; clips: { id: number; title: string; count: number }[] }

/** Likes donnés pendant une période et toujours là, sans ceux de l'administrateur connecté. */
export async function likeStats(db: Database, since: number, until: number, admin: string): Promise<LikeStats> {
    await prepareLikes(db);
    const mine = "COALESCE(user_id, '') <> ?1";
    const [counts, clips] = await Promise.all([
        db.prepare(`SELECT COUNT(*) AS total, COUNT(iif(at >= ?2 AND at < ?3, 1, NULL)) AS given, COUNT(iif(at >= ?2 AND at < ?3, user_id, NULL)) AS members FROM clip_likes WHERE ${mine}`)
            .bind(admin, since, until).first<Omit<LikeStats, 'clips'>>(),
        db.prepare(`SELECT clip_id AS id, COUNT(*) AS count FROM clip_likes WHERE ${mine} AND at >= ?2 AND at < ?3 GROUP BY clip_id ORDER BY count DESC, MAX(at) DESC LIMIT 50`)
            .bind(admin, since, until).all<{ id: number; count: number }>(),
    ]);
    return { given: counts?.given ?? 0, members: counts?.members ?? 0, total: counts?.total ?? 0, clips: clips.results.map(clip => ({ ...clip, title: '' })) };
}

export async function likesResponse(request: Request, url: URL, env: AccountEnv & { DB: Database }): Promise<Response> {
    const id = Number(LIKES_PATH.exec(url.pathname)?.[1]);
    const { method } = request;
    if (method !== 'GET' && method !== 'POST' && method !== 'DELETE') return fail(405, 'method');
    // Une autre page web ne peut rien envoyer au nom d'un visiteur.
    if (method !== 'GET' && request.headers.get('origin') !== url.origin) return fail(403, 'origin');
    const user = isReady(env) ? await currentUser(request, env) : null;
    if (method !== 'GET') {
        if (!await allowed(env.ACCOUNT_LIMIT, user?.id ?? `like:${rateLimitKey(request)}`)) return fail(429, 'slow');
        if (!await withinBudget(request, env, 'like')) return fail(429, 'full');
        if (method === 'POST' && isPostId(id) && !await isPublished(env.DB, id)) return fail(404, 'missing');
    }
    await prepareLikes(env.DB);
    const connection = await hmac(env.ACCOUNT_KEY ?? 'sakugaa', `like|${id}|${rateLimitKey(request)}`);
    const who = user?.id ?? connection;
    if (method === 'POST') await env.DB.prepare('INSERT OR IGNORE INTO clip_likes (clip_id, who, user_id, at) VALUES (?, ?, ?, ?)').bind(id, who, user?.id ?? null, now()).run();
    // Mis avant de se connecter, il part aussi.
    if (method === 'DELETE') await env.DB.prepare('DELETE FROM clip_likes WHERE clip_id = ? AND who IN (?, ?)').bind(id, who, connection).run();
    // Le fil montre aussi combien de commentaires attendent ; sans la table des comptes, aucun.
    const comments = method !== 'GET' ? null : env.DB.prepare('SELECT COUNT(*) AS n FROM comments c JOIN users u ON u.id = c.user_id WHERE c.clip_id = ? AND u.banned = 0')
        .bind(id).first<{ n: number }>().catch(() => null);
    const row = await env.DB.prepare('SELECT COUNT(*) AS likes, COALESCE(SUM(who = ?2), 0) AS mine FROM clip_likes WHERE clip_id = ?1').bind(id, who).first<{ likes: number; mine: number }>();
    return json({ likes: row?.likes ?? 0, mine: Boolean(row?.mine), ...(comments && { comments: (await comments)?.n ?? 0 }) });
}
