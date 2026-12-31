/**
 * Comptes, favoris, commentaires et clips proposés (posts.ts). Servi directement par le Worker, sans démarrer
 * Next : plus rapide.
 * Règle : hors modération, chaque requête SQL qui modifie quelque chose porte
 * l'identifiant du compte connecté, jamais un identifiant envoyé par le navigateur.
 */
import { FAVORITES_BATCH, MAX_FAVORITES, mentions, parseComment, parseName, REPORT_REASONS } from '../lib/account-rules';
import { PAIR } from '../lib/match-record';
import { postingOf } from '../lib/posting';
import { isPostId } from '../lib/posts';
import { isRemoved } from '../lib/removed';
import { rateLimitKey } from '../lib/rate-limit';
import { collectStats, tidyEmpty, type AnalyticsEnv } from './analytics';
import { moderateParts, moderateTags, PART_PATH, tagsResponse, WRONG_PATH } from './clip-tags';
import { dailyReport } from './daily';
import { saveAvatar, serveAvatar } from './avatar';
import { allowed, isReady, siteOrigin, type AccountEnv, type ReadyEnv } from './env';
import { finishLogin, startLogin } from './google';
import { fail, json, readJson as readBody } from './http';
import { acceptFix, findClips, fixedReports, keepMatch, listMatches, parseClips, redoMatch, refuseMatch, seeFixedReports } from './matches';
import { PERIODS } from './period';
import { LIKES_PATH, likesResponse } from './likes';
import { isPublished, moderatePosts, postsResponse, removePostsOf, servePostFile, unseenAnswers } from './posts';
import { listRemoved, removeClip, restoreClip } from './removed';
import { clearedCookies, currentUser, now, type SessionUser } from './session';

const ROUTES = /^\/api\/(auth|me|avatar|favorites|comments|notifications|posts|tags|likes|admin)(\/|$)/;
const MAX_BODY = 1_000_000;
const PAGE = 20;
/** Réponses envoyées au plus pour une page de discussions : les dernières écrites. */
const MAX_REPLIES = 300;
const COMMENTS_PER_DAY = 50;
/** Supprimer un compte : la connexion doit dater de moins de dix minutes. */
const RECENT = 600;
/** La modération redemande une connexion au bout de douze heures. */
const ADMIN_SESSION = 43_200;

interface Context { waitUntil(task: Promise<unknown>): void }

const readJson = (request: Request) => readBody(request, MAX_BODY);

/** Numéro de clip ou de commentaire. */
const parseId = (value: unknown) => {
    const id = Number(value);
    return Number.isInteger(id) && id > 0 && id < 1e9 ? id : null;
};

/** Ne garde que les champs attendus : ce que le navigateur envoie n'est jamais recopié tel quel. */
function parseClip(value: unknown) {
    if (typeof value !== 'object' || value === null) return null;
    const clip = value as Record<string, unknown>;
    const id = parseId(clip.id);
    if (!id) return null;
    const text = (key: string, max: number) => {
        const field = clip[key];
        return typeof field === 'string' ? field.slice(0, max) : '';
    };
    const address = (key: string) => {
        const path = text(key, 500);
        return /^(\/(?![/\\])|https:\/\/(www\.)?sakugabooru\.com\/)/.test(path) ? path : '';
    };
    return {
        id,
        title: text('title', 200),
        animators: text('animators', 300),
        score: Math.trunc(Number(clip.score)) || 0,
        isVideo: clip.isVideo === true,
        videoSrc: address('videoSrc'),
        frame: address('frame'),
        poster: address('poster'),
        explicit: clip.explicit === true,
        comparable: clip.comparable === true,
    };
}

async function listFavorites(env: ReadyEnv, userId: string, ctx: Context): Promise<unknown[]> {
    const { results } = await env.DB.prepare('SELECT clip_id AS id, clip FROM favorites WHERE user_id = ? ORDER BY added_at DESC LIMIT ?')
        .bind(userId, MAX_FAVORITES).all<{ id: number; clip: string }>();
    return results.filter(row => !isRemoved(ctx, row.id)).map(row => JSON.parse(row.clip) as unknown);
}

async function favorites(request: Request, id: string | undefined, env: ReadyEnv, user: SessionUser, ctx: Context): Promise<Response> {
    if (request.method === 'GET') return json({ clips: await listFavorites(env, user.id, ctx) });
    if (request.method === 'DELETE') {
        // Sans numéro dans l'adresse : plusieurs clips d'un coup.
        const wanted = id === undefined ? (await readJson(request))?.ids : [id];
        if (!Array.isArray(wanted) || wanted.length > MAX_FAVORITES) return fail(400, 'invalid');
        const ids = wanted.map(parseId).filter(clip => clip !== null);
        await env.DB.prepare('DELETE FROM favorites WHERE user_id = ? AND clip_id IN (SELECT value FROM json_each(?))').bind(user.id, JSON.stringify(ids)).run();
        return json({ ok: true });
    }
    if (request.method !== 'PUT') return fail(405, 'method');
    const body = await readJson(request);
    if (!Array.isArray(body?.clips) || body.clips.length > FAVORITES_BATCH) return fail(400, 'invalid');
    const clips = body.clips.map(parseClip).filter(clip => clip !== null);
    // Le premier reste le plus récent. Une longue liste arrive en plusieurs envois, les plus anciens
    // d'abord : chacun se place après le précédent, même envoyé dans la même seconde.
    const last = await env.DB.prepare('SELECT MAX(added_at) AS at FROM favorites WHERE user_id = ?').bind(user.id).first<{ at: number | null }>();
    const at = Math.max(Date.now(), (last?.at ?? 0) + clips.length);
    const rows = JSON.stringify(clips.map((clip, i) => ({ id: clip.id, clip: JSON.stringify(clip), at: at - i })));
    await env.DB.prepare(`
        INSERT INTO favorites (user_id, clip_id, clip, added_at)
        SELECT ?1, value ->> 'id', value ->> 'clip', value ->> 'at' FROM json_each(?2)
        WHERE value ->> 'id' NOT IN (SELECT clip_id FROM favorites WHERE user_id = ?1)
        ORDER BY value ->> 'at' DESC
        LIMIT MAX(0, ?3 - (SELECT COUNT(*) FROM favorites WHERE user_id = ?1))
        ON CONFLICT (user_id, clip_id) DO NOTHING`).bind(user.id, rows, MAX_FAVORITES).run();
    // Toute la liste est lourde : seulement si le navigateur en a besoin.
    if (body.quiet === true) return json({ ok: true });
    return json({ clips: await listFavorites(env, user.id, ctx) });
}

async function listComments(url: URL, env: ReadyEnv, user: SessionUser | null): Promise<Response> {
    const clip = parseId(url.searchParams.get('clip'));
    if (!clip) return fail(400, 'invalid');
    const select = `
        SELECT c.id, c.body, c.created_at AS createdAt, u.name, a.id AS avatar, c.user_id = ?1 AS mine, c.root_id AS root
        FROM comments c JOIN users u ON u.id = c.user_id LEFT JOIN avatars a ON a.user_id = u.id`;
    type Row = { id: number; body: string; createdAt: number; name: string; avatar: string | null; mine: number; root: number | null };
    const viewer = user?.id ?? '';
    const { results } = await env.DB.prepare(`${select}
        WHERE c.clip_id = ?2 AND c.root_id IS NULL AND c.id < ?3 AND u.banned = 0 ORDER BY c.id DESC LIMIT ?4`)
        .bind(viewer, clip, parseId(url.searchParams.get('before')) ?? 1e12, PAGE + 1).all<Row>();
    const threads = results.slice(0, PAGE);
    const replies = threads.length
        ? (await env.DB.prepare(`${select}
            WHERE c.root_id IN (SELECT value FROM json_each(?2)) AND u.banned = 0 ORDER BY c.id DESC LIMIT ?3`)
            .bind(viewer, JSON.stringify(threads.map(thread => thread.id)), MAX_REPLIES).all<Row>()).results.reverse()
        : [];
    const clean = ({ root: _, ...row }: Row) => ({ ...row, mine: row.mine === 1 });
    return json({
        comments: threads.map(thread => ({ ...clean(thread), replies: replies.filter(reply => reply.root === thread.id).map(clean) })),
        more: results.length > PAGE,
    });
}

/** Compte les messages du jour, même supprimés ensuite : chacun envoie un e-mail. */
async function underQuota(env: ReadyEnv, userId: string): Promise<boolean> {
    const day = Math.floor(now() / 86_400);
    const count = () => env.DB.prepare(`
        INSERT INTO comment_quota (user_id, day, used) VALUES (?1, ?2, 1)
        ON CONFLICT (user_id) DO UPDATE SET used = iif(day = ?2, used + 1, 1), day = ?2 RETURNING used`)
        .bind(userId, day).first<{ used: number }>();
    const row = await count().catch(async () => {
        // Créée au premier besoin.
        await env.DB.prepare('CREATE TABLE IF NOT EXISTS comment_quota (user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, day INTEGER NOT NULL, used INTEGER NOT NULL)').run();
        return count();
    });
    return (row?.used ?? 1) <= COMMENTS_PER_DAY;
}

async function writeComment(request: Request, env: ReadyEnv, user: SessionUser, ctx: Context): Promise<Response> {
    if (!user.name) return fail(403, 'name');
    const body = await readJson(request);
    const clip = parseId(body?.clip);
    const text = parseComment(body?.body);
    if (!clip || !text) return fail(400, 'invalid');
    if (!await allowed(env.COMMENT_LIMIT, user.id)) return fail(429, 'slow');
    if (isPostId(clip) && !await isPublished(env.DB, clip)) return fail(404, 'missing');

    const replied = body?.replyTo === undefined ? null : await env.DB.prepare(
        'SELECT c.user_id AS author, COALESCE(c.root_id, c.id) AS root FROM comments c JOIN users u ON u.id = c.user_id WHERE c.id = ? AND c.clip_id = ? AND u.banned = 0'
    ).bind(parseId(body.replyTo), clip).first<{ author: string; root: number }>();
    if (body?.replyTo !== undefined && !replied) return fail(404, 'missing');

    if (!await underQuota(env, user.id)) return fail(429, 'slow');
    const row = await env.DB.prepare('INSERT INTO comments (clip_id, user_id, body, created_at, root_id) VALUES (?, ?, ?, ?, ?) RETURNING id')
        .bind(clip, user.id, text, now(), replied?.root ?? null).first<{ id: number }>();
    if (!row) return fail(500, 'server');

    const names = mentions(text);
    if (replied || names.length) {
        await env.DB.prepare(`
            INSERT INTO notifications (user_id, comment_id)
            SELECT id, ?1 FROM users WHERE banned = 0 AND id <> ?2 AND (id = ?3 OR name IN (SELECT value FROM json_each(?4)))`)
            .bind(row.id, user.id, replied?.author ?? '', JSON.stringify(names)).run();
    }
    // Prévient l'administrateur, sauf pour ses propres messages. Sans le texte : rien de piégé n'arrive dans sa boîte.
    if (!user.admin && env.EMAIL && env.CONTACT_EMAIL) {
        ctx.waitUntil(env.EMAIL.send({
            to: env.CONTACT_EMAIL,
            from: { email: 'contact@sakugaa.com', name: 'Sakugaa' },
            subject: `[Sakugaa] ${replied ? 'Nouvelle réponse' : 'Nouveau commentaire'} de ${user.name}`,
            text: `${user.name} a écrit ${replied ? 'une réponse' : 'un commentaire'} sur le clip ${clip}.\n\nLe lire : ${siteOrigin(env)}/clips/${clip}#comment-${row.id}\nModérer : ${siteOrigin(env)}/account`,
        }).catch(() => console.error('Commentaire : e-mail non envoyé')));
    }
    return json({ comment: { id: row.id, body: text, createdAt: now(), name: user.name, avatar: user.avatar, mine: true } }, 201);
}

async function notifications(request: Request, action: string | undefined, env: ReadyEnv, user: SessionUser): Promise<Response> {
    if (request.method === 'GET' && !action) {
        const [{ results }, fixed] = await Promise.all([env.DB.prepare(`
            SELECT c.id, c.clip_id AS clipId, c.body, c.created_at AS createdAt, u.name, a.id AS avatar, n.seen
            FROM notifications n JOIN comments c ON c.id = n.comment_id JOIN users u ON u.id = c.user_id LEFT JOIN avatars a ON a.user_id = u.id
            WHERE n.user_id = ? AND u.banned = 0 ORDER BY n.comment_id DESC LIMIT 30`).bind(user.id).all<{ seen: number }>(), fixedReports(env.DB, user.id)]);
        return json({ notifications: results.map(row => ({ ...row, seen: row.seen === 1 })), fixed });
    }
    if (request.method === 'POST' && action === 'seen') {
        await Promise.all([env.DB.prepare('UPDATE notifications SET seen = 1 WHERE user_id = ? AND seen = 0').bind(user.id).run(), seeFixedReports(env.DB, user.id)]);
        return json({ ok: true });
    }
    return fail(405, 'method');
}

async function report(request: Request, id: number, env: ReadyEnv, user: SessionUser, ctx: Context): Promise<Response> {
    const reason = String((await readJson(request))?.reason);
    if (!Object.hasOwn(REPORT_REASONS, reason)) return fail(400, 'invalid');
    if (!await allowed(env.COMMENT_LIMIT, `report:${user.id}`)) return fail(429, 'slow');
    const { meta } = await env.DB.prepare(`
        INSERT INTO reports (comment_id, user_id, reason, created_at)
        SELECT id, ?2, ?3, ?4 FROM comments WHERE id = ?1 AND user_id <> ?2
        ON CONFLICT DO NOTHING`).bind(id, user.id, reason, now()).run();
    const count = meta.changes
        ? await env.DB.prepare('SELECT COUNT(*) AS n FROM reports WHERE comment_id = ?').bind(id).first<{ n: number }>()
        : null;
    // Un seul e-mail par commentaire, au premier signalement.
    if (count?.n === 1 && env.EMAIL && env.CONTACT_EMAIL) {
        ctx.waitUntil(env.EMAIL.send({
            to: env.CONTACT_EMAIL,
            from: { email: 'contact@sakugaa.com', name: 'Sakugaa' },
            subject: '[Sakugaa] Commentaire signalé',
            text: `Un commentaire a été signalé (${reason}).\n\nÀ vérifier ici : ${siteOrigin(env)}/account`,
        }).catch(() => console.error('Signalement : e-mail non envoyé')));
    }
    return json({ ok: true });
}

async function comments(request: Request, url: URL, [id, action]: string[], env: ReadyEnv, user: SessionUser | null, ctx: Context): Promise<Response> {
    if (request.method === 'GET' && !id) return listComments(url, env, user);
    if (!user) return fail(401, 'signin');
    if (request.method === 'POST' && !id) return writeComment(request, env, user, ctx);
    const comment = parseId(id);
    if (!comment) return fail(404, 'missing');
    if (request.method === 'DELETE' && !action) {
        const { meta } = await env.DB.prepare('DELETE FROM comments WHERE id = ? AND user_id = ?').bind(comment, user.id).run();
        return meta.changes ? json({ ok: true }) : fail(404, 'missing');
    }
    if (request.method === 'POST' && action === 'report') return report(request, comment, env, user, ctx);
    return fail(405, 'method');
}

async function moderate(request: Request, [kind, id = '', action]: string[], env: ReadyEnv, user: SessionUser): Promise<Response> {
    // Même réponse qu'une adresse inconnue : rien n'indique que la modération est ici.
    if (!user.admin) return fail(404, 'missing');
    if (now() - user.since > ADMIN_SESSION) return fail(403, 'recent');
    const columns = 'c.id, c.body, c.clip_id AS clipId, c.created_at AS createdAt, u.id AS userId, u.name, a.id AS avatar';
    const own = (row: { userId: string }) => ({ ...row, own: row.userId === user.id });
    if (request.method === 'GET' && kind === 'stats') {
        const asked = new URL(request.url).searchParams.get('period');
        return json(await collectStats(env as AnalyticsEnv, PERIODS.find(id => id === asked) ?? 'today'));
    }
    if (request.method === 'GET' && kind === 'daily') return json(await dailyReport(env as AnalyticsEnv));
    if (request.method === 'POST' && kind === 'tidy') {
        await tidyEmpty(env.DB);
        return json({ ok: true });
    }
    if (kind === 'matches') {
        if (request.method === 'GET' && action === 'open' && PAIR.test(id)) {
            const found = await findClips(id);
            if (!found) return new Response('Un de ces deux clips n\'est plus sur Sakugabooru.', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
            return new Response(null, { status: 302, headers: { Location: `/clips/${found[0]}?compare=1&with=${found[1]}`, 'Cache-Control': 'no-store' } });
        }
        if (request.method === 'GET') return json(await listMatches(env.DB));
        const body = await readJson(request);
        const clips = parseClips(body?.clips);
        if (request.method !== 'POST' || !PAIR.test(id) || !clips) return fail(400, 'invalid');
        if (action === 'keep') {
            if (!await keepMatch(request, env, env.DB, id, clips)) return fail(404, 'missing');
        }
        else if (action === 'redo') await redoMatch(env.DB, id);
        else if (action === 'none') await refuseMatch(env.DB, id, clips);
        else if (action === 'accept') {
            if (!await acceptFix(env.DB, id, clips, String(body?.voter))) return fail(404, 'missing');
        }
        else return fail(400, 'invalid');
        return json({ ok: true });
    }
    if (kind === 'posts') return moderatePosts(request, id, action, env);
    if (kind === 'tags') return moderateTags(request, id, env);
    if (kind === 'parts') return moderateParts(request, id, env);
    if (kind === 'removed') {
        if (request.method === 'GET') return json({ clips: await listRemoved(env.DB) });
        const clip = parseId(id);
        if (!clip) return fail(400, 'invalid');
        if (request.method === 'DELETE') await restoreClip(env.DB, clip);
        else {
            const body = await readJson(request);
            const file = /\/([a-f0-9]{32})\.\w+$/i.exec(String(body?.file))?.[1]?.toLowerCase();
            if (request.method !== 'PUT' || !file) return fail(400, 'invalid');
            await removeClip(env.DB, env.FRAMES, { id: clip, file, title: String(body?.title).slice(0, 200) });
        }
        return json({ ok: true });
    }
    if (request.method === 'GET' && kind === 'comments') {
        const before = parseId(new URL(request.url).searchParams.get('before')) ?? 1e12;
        const { results } = await env.DB.prepare(`
            SELECT ${columns} FROM comments c JOIN users u ON u.id = c.user_id LEFT JOIN avatars a ON a.user_id = u.id
            WHERE c.id < ? AND u.banned = 0 ORDER BY c.id DESC LIMIT ?`).bind(before, PAGE + 1).all<{ userId: string }>();
        return json({ messages: results.slice(0, PAGE).map(own), more: results.length > PAGE });
    }
    if (request.method === 'GET' && kind === 'reports') {
        const { results } = await env.DB.prepare(`
            SELECT ${columns},
                   GROUP_CONCAT(DISTINCT r.reason) AS reasons, COUNT(*) AS count
            FROM reports r JOIN comments c ON c.id = r.comment_id JOIN users u ON u.id = c.user_id LEFT JOIN avatars a ON a.user_id = u.id
            WHERE u.banned = 0 GROUP BY c.id ORDER BY count DESC, c.id DESC LIMIT 100`).all<{ userId: string }>();
        const blocked = await env.DB.prepare('SELECT id, name FROM users WHERE banned = 1 ORDER BY name LIMIT 200').all();
        return json({ reports: results.map(own), blocked: blocked.results });
    }
    if (request.method !== 'POST') return fail(405, 'method');
    if (kind === 'comments' && action === 'keep') {
        await env.DB.prepare('DELETE FROM reports WHERE comment_id = ?').bind(parseId(id)).run();
    } else if (kind === 'comments' && action === 'remove') {
        await env.DB.prepare('DELETE FROM comments WHERE id = ?').bind(parseId(id)).run();
    } else if (kind === 'users' && action === 'avatar') {
        await env.DB.prepare('DELETE FROM avatars WHERE user_id = ?').bind(id).run();
    } else if (kind === 'users' && action === 'unban') {
        await env.DB.prepare('UPDATE users SET banned = 0 WHERE id = ?').bind(id).run();
    } else if (kind === 'users' && action === 'ban' && id !== user.id) {
        await env.DB.batch([
            env.DB.prepare('UPDATE users SET banned = 1 WHERE id = ?').bind(id),
            env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id),
        ]);
    } else {
        return fail(404, 'missing');
    }
    return json({ ok: true });
}

async function rename(request: Request, env: ReadyEnv, user: SessionUser): Promise<Response> {
    const name = parseName((await readJson(request))?.name);
    if (!name) return fail(400, 'invalid');
    try {
        await env.DB.prepare('UPDATE users SET name = ? WHERE id = ?').bind(name, user.id).run();
    } catch (error) {
        if (/UNIQUE/i.test(String(error))) return fail(409, 'taken');
        throw error;
    }
    return json({ name });
}

async function me(request: Request, action: string | undefined, env: ReadyEnv, user: SessionUser | null, ctx: Context): Promise<Response> {
    if (request.method === 'GET') {
        if (!user) return json({ user: null }, 200, clearedCookies());
        const [row, answers, fixed] = await Promise.all([
            env.DB.prepare(`
                SELECT COUNT(*) AS unread FROM notifications n JOIN comments c ON c.id = n.comment_id JOIN users u ON u.id = c.user_id
                WHERE n.user_id = ? AND n.seen = 0 AND u.banned = 0`).bind(user.id).first<{ unread: number }>(),
            unseenAnswers(env.DB, user.id),
            fixedReports(env.DB, user.id),
        ]);
        return json({ user: { id: user.id, name: user.name, avatar: user.avatar, admin: user.admin, unread: (row?.unread ?? 0) + answers + fixed.filter(({ seen }) => !seen).length, posting: user.admin || postingOf(ctx).open } });
    }
    if (!user) return fail(401, 'signin');
    if (request.method === 'PUT' && action === 'name') return rename(request, env, user);
    if (request.method === 'PUT' && action === 'avatar') {
        if (!await allowed(env.COMMENT_LIMIT, `avatar:${user.id}`)) return fail(429, 'slow');
        const avatar = await saveAvatar(request, env, user.id);
        return avatar ? json({ avatar }) : fail(400, 'image');
    }
    if (request.method === 'DELETE' && action === 'avatar') {
        await env.DB.prepare('DELETE FROM avatars WHERE user_id = ?').bind(user.id).run();
        return json({ avatar: null });
    }
    if (request.method === 'DELETE' && !action) {
        if (now() - user.since > RECENT) return fail(403, 'recent');
        await removePostsOf(env, user.id);
        // Sessions, photo, favoris, commentaires et signalements partent avec le compte.
        await env.DB.prepare('DELETE FROM users WHERE id = ?').bind(user.id).run();
        return json({ ok: true }, 200, clearedCookies());
    }
    return fail(405, 'method');
}

async function signOut(everywhere: boolean, env: ReadyEnv, user: SessionUser | null): Promise<Response> {
    if (user) {
        await (everywhere
            ? env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(user.id)
            : env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(user.tokenHash)).run();
    }
    return json({ ok: true }, 200, clearedCookies());
}

async function route(request: Request, url: URL, env: ReadyEnv, ctx: Context): Promise<Response> {
    const [area, ...parts] = url.pathname.slice('/api/'.length).split('/').filter(Boolean);
    const reading = request.method === 'GET';
    // Pour un aperçu de lien, certains sites demandent d'abord l'en-tête seul.
    if (area === 'posts' && parts[0]?.includes('.') && (reading || request.method === 'HEAD')) return servePostFile(request, parts[0], env);
    // Une autre page web ne peut rien faire au nom d'un visiteur connecté.
    if (!reading && request.headers.get('origin') !== siteOrigin(env)) return fail(403, 'origin');

    if (area === 'auth' && reading) {
        if (!await allowed(env.LOGIN_LIMIT, rateLimitKey(request))) return Response.redirect(`${siteOrigin(env)}/account?error=slow`, 302);
        if (parts[0] === 'google') return startLogin(url, env);
        if (parts[0] === 'callback') return finishLogin(request, url, env);
        return fail(404, 'missing');
    }

    if (area === 'avatar') return reading && parts[0] ? serveAvatar(parts[0], env) : fail(404, 'missing');

    const user = await currentUser(request, env);
    if (!reading && user && !await allowed(env.ACCOUNT_LIMIT, user.id)) return fail(429, 'slow');

    if (area === 'auth') return parts[0] === 'signout' && request.method === 'POST' ? signOut(parts[1] === 'everywhere', env, user) : fail(404, 'missing');
    if (area === 'me') return me(request, parts[0], env, user, ctx);
    if (area === 'comments') return comments(request, url, parts, env, user, ctx);
    if (!user) return area === 'admin' ? fail(404, 'missing') : fail(401, 'signin');
    if (area === 'favorites') return favorites(request, parts[0], env, user, ctx);
    if (area === 'notifications') return notifications(request, parts[0], env, user);
    if (area === 'posts') return postsResponse(request, parts, env, user, postingOf(ctx).open, ctx);
    return moderate(request, parts, env, user);
}

/** Répond aux adresses des comptes ; null pour tout le reste du site. */
export async function accountResponse(request: Request, url: URL, env: AccountEnv, ctx: Context): Promise<Response | null> {
    if (!ROUTES.test(url.pathname)) return null;
    // Proposer une étiquette ou aimer un clip ne demande pas de compte.
    const liking = LIKES_PATH.test(url.pathname);
    const open = (liking || ['/api/tags', PART_PATH, WRONG_PATH].includes(url.pathname)) && env.DB ? { ...env, DB: env.DB } : null;
    try {
        if (open) return await (liking ? likesResponse : tagsResponse)(request, url, open);
        if (!isReady(env)) return fail(503, 'unavailable');
        return await route(request, url, env, ctx);
    } catch (error) {
        console.error('Comptes', url.pathname, error instanceof Error ? error.message : 'erreur inconnue');
        return fail(500, 'server');
    }
}
