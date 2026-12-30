/**
 * Étiquettes proposées par les visiteurs (règles : lib/clip-tags.ts). Rien n'est visible avant que l'administrateur ne l'accepte.
 */
import { parseLine } from '../lib/account-rules';
import { isGroup, MAX_SENT, MAX_WAITING_TAGS, parseStudio, parseTag, parseWork, toAddedTags, type AddedLine, type AddedTags, type TagGroup } from '../lib/clip-tags';
import { isPostId } from '../lib/posts';
import { rateLimitKey } from '../lib/rate-limit';
import { decidePart, listParts, PARTS_TABLE, proposePart, type PartList } from './clip-parts';
import { withinBudget } from './day-budget';
import { allowed, isReady, type AccountEnv, type Database, type ReadyEnv } from './env';
import { fail, json, readJson } from './http';
import { keptList, orNone } from './kept';
import { currentUser, now } from './session';

/** Proposer qui a animé un passage. */
export const PART_PATH = '/api/tags/part';
/** Signaler une étiquette fausse. */
export const WRONG_PATH = '/api/tags/wrong';
const MAX_BODY = 10_000;
/** Propositions en attente au plus, tous visiteurs réunis. */
const MAX_QUEUE = 1_000;
/** Dont celles envoyées sans compte : elles ne peuvent pas prendre toute la place. */
const MAX_OPEN_QUEUE = 500;
const LISTED = 60;
/** Un refus empêche de reproposer la même chose pendant ce temps. */
const REFUSED_SECONDS = 30 * 86_400;
/** Image d'une carte du site, pour la montrer dans /admin. */
const IMAGE = /^\/api\/(?:frame|small|proxy)\/[a-z0-9/._-]{1,120}$/i;

/** Créée au premier besoin. L'étiquette acceptée reste quand le compte de son auteur est supprimé. */
let ready = false;
async function prepare(db: Database): Promise<void> {
    if (ready) return;
    await db.batch([
        db.prepare(`CREATE TABLE IF NOT EXISTS clip_tags (clip INTEGER NOT NULL, tag TEXT NOT NULL, kind TEXT NOT NULL, status TEXT NOT NULL,
            user_id TEXT REFERENCES users(id) ON DELETE SET NULL, series TEXT NOT NULL DEFAULT '', title TEXT NOT NULL, image TEXT NOT NULL, created_at INTEGER NOT NULL, decided_at INTEGER,
            PRIMARY KEY (clip, tag)) WITHOUT ROWID`),
        db.prepare('CREATE INDEX IF NOT EXISTS clip_tags_status ON clip_tags (status, decided_at)'),
        db.prepare('CREATE INDEX IF NOT EXISTS clip_tags_user ON clip_tags (user_id)'),
        db.prepare(PARTS_TABLE),
        // « clip » et « tag » : l'étiquette acceptée. « seen » : le clip d'où on la signale. « better » : le bon studio, d'après un visiteur. « decided_at » : gardée malgré tout.
        db.prepare(`CREATE TABLE IF NOT EXISTS tag_reports (clip INTEGER NOT NULL, tag TEXT NOT NULL, seen INTEGER NOT NULL, title TEXT NOT NULL, image TEXT NOT NULL, count INTEGER NOT NULL, better TEXT,
            created_at INTEGER NOT NULL, decided_at INTEGER, PRIMARY KEY (clip, tag)) WITHOUT ROWID`),
    ]);
    ready = true;
}

const kept = keptList<AddedLine, AddedTags>({
    key: 'https://sakugaa.com/__tags',
    name: 'Étiquettes des visiteurs',
    read: db => orNone(db.prepare(`SELECT clip, tag, kind, series, decided_at AS at, NULL AS start, NULL AS stop FROM clip_tags WHERE status = 'accepted'
        UNION ALL SELECT clip, artist, 'animator', '', decided_at, start, stop FROM clip_parts WHERE status = 'accepted'`).all<AddedLine>().then(({ results }) => results)),
    toList: toAddedTags,
});
export const currentTags = kept.current;

const parseClip = (value: unknown) => (Number.isInteger(value) && Number(value) > 0 && Number(value) < 1e9 && !isPostId(Number(value)) ? Number(value) : null);

/** Propositions en attente du visiteur connecté pour un clip, ou de nouvelles. Proposer ne demande pas de compte. */
export async function tagsResponse(request: Request, url: URL, env: AccountEnv & { DB: Database }): Promise<Response> {
    // Une autre page web ne peut rien envoyer au nom d'un visiteur.
    if (request.method !== 'GET' && request.headers.get('origin') !== url.origin) return fail(403, 'origin');
    const user = isReady(env) ? await currentUser(request, env) : null;
    if (request.method !== 'GET' && !await allowed(env.ACCOUNT_LIMIT, user?.id ?? `tag:${rateLimitKey(request)}`)) return fail(429, 'slow');
    await prepare(env.DB);
    if (request.method === 'GET') {
        const clip = parseClip(Number(url.searchParams.get('clip')));
        if (!clip) return fail(400, 'invalid');
        if (!user) return json({ waiting: [] });
        const { results } = await env.DB.prepare("SELECT tag, kind FROM clip_tags WHERE clip = ? AND user_id = ? AND status = 'waiting' ORDER BY tag").bind(clip, user.id).all<{ tag: string; kind: TagGroup }>();
        return json({ waiting: results });
    }
    if (request.method !== 'POST') return fail(405, 'method');

    const body = await readJson(request, MAX_BODY);
    const [clip, title, image] = [parseClip(body?.clip), parseLine(body?.title, 200), typeof body?.image === 'string' && IMAGE.test(body.image) ? body.image : ''];
    if (!clip || title === null) return fail(400, 'invalid');
    const withinDay = (count: number) => withinBudget(request, env, user ? 'tag' : 'openTag', count);
    if (url.pathname === PART_PATH) return proposePart(env.DB, { clip, title, image, userId: user?.id ?? null, body }, () => withinDay(1));
    if (url.pathname === WRONG_PATH) {
        const [from, tag] = [parseClip(body?.from), parseTag(body?.tag)];
        if (!from || !tag) return fail(400, 'invalid');
        // Déjà retirée : la page du visiteur datait un peu.
        if (!await env.DB.prepare("SELECT 1 AS found FROM clip_tags WHERE clip = ? AND tag = ? AND status = 'accepted'").bind(from, tag).first()) return json({ ok: true });
        // Dit juste après le signalement, qui est déjà compté.
        const better = body?.better === undefined ? null : parseStudio(body.better);
        if (body?.better !== undefined && (!better || better === tag)) return fail(400, 'invalid');
        if (!await withinBudget(request, env, 'report', 1)) return fail(429, 'day');
        await env.DB.prepare(`INSERT INTO tag_reports (clip, tag, seen, title, image, count, better, created_at) VALUES (?1, ?2, ?3, ?4, ?5, 1, ?6, ?7)
            ON CONFLICT (clip, tag) DO UPDATE SET count = count + (?6 IS NULL), better = COALESCE(?6, better)`).bind(from, tag, clip, title, image, better, now()).run();
        return json({ ok: true });
    }
    // Anime du clip, et sa saison : ses personnages ne sont proposés que là, et son studio vaut pour toute la saison.
    const series = Array.isArray(body?.series) ? body.series.slice(0, 6).filter(name => typeof name === 'string' && /^\S{1,100}$/.test(name)).join(' ') : '';
    const sent: unknown[] = Array.isArray(body?.tags) ? body.tags : [];
    const tags = sent.slice(0, MAX_SENT).flatMap(item => {
        const { name, kind } = (item ?? {}) as { name?: unknown; kind?: unknown };
        const tag = parseTag(name);
        return tag && isGroup(kind) ? [{ tag, kind }] : [];
    });
    if (!tags.length || tags.length !== sent.length) return fail(400, 'invalid');

    const used = await env.DB.prepare("SELECT COUNT(*) AS waiting, COALESCE(SUM(user_id IS ?), 0) AS mine FROM clip_tags WHERE status = 'waiting'").bind(user?.id ?? null).first<{ waiting: number; mine: number }>();
    if (used && used.mine + tags.length > (user ? MAX_WAITING_TAGS : MAX_OPEN_QUEUE)) return user ? fail(409, 'waiting') : fail(503, 'full');
    if (used && used.waiting + tags.length > MAX_QUEUE) return fail(503, 'full');
    if (!await withinDay(tags.length)) return fail(429, 'day');
    // Déjà proposée par quelqu'un d'autre, ou refusée : elle ne change pas.
    await env.DB.batch(tags.map(({ tag, kind }) => env.DB.prepare(`INSERT OR IGNORE INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at)
        VALUES (?, ?, ?, 'waiting', ?, ?, ?, ?, ?)`).bind(clip, tag, kind, user?.id ?? null, series, title, image, now())));
    return json({ ok: true });
}

export interface TagRow { clip: number; tag: string; kind: TagGroup; series: string; title: string; image: string; at: number; name: string | null }
/** Étiquette acceptée que des visiteurs disent fausse. */
export interface ReportRow { clip: number; tag: string; kind: TagGroup; series: string; seen: number; title: string; image: string; count: number; better: string | null; at: number }
/** « uses » : clips qui portent déjà cette étiquette. */
export interface TagList { waiting: (TagRow & { uses: number })[]; accepted: TagRow[]; count: number; reports: ReportRow[]; parts: PartList }

async function listAll(db: Database): Promise<TagList> {
    const columns = 't.clip, t.tag, t.kind, t.series, t.title, t.image, u.name';
    const from = 'FROM clip_tags t LEFT JOIN users u ON u.id = t.user_id WHERE';
    const [waiting, accepted, total, reports, parts] = await Promise.all([
        db.prepare(`SELECT ${columns}, t.created_at AS at, (SELECT COUNT(*) FROM clip_tags o WHERE o.tag = t.tag AND o.status = 'accepted') AS uses
            ${from} t.status = 'waiting' AND COALESCE(u.banned, 0) = 0 ORDER BY t.created_at, t.clip, t.tag LIMIT ?`).bind(MAX_QUEUE).all<TagRow & { uses: number }>(),
        db.prepare(`SELECT ${columns}, t.decided_at AS at ${from} t.status = 'accepted' ORDER BY t.decided_at DESC, t.clip, t.tag LIMIT ?`).bind(LISTED).all<TagRow>(),
        db.prepare("SELECT COUNT(*) AS count FROM clip_tags WHERE status = 'accepted'").first<{ count: number }>(),
        db.prepare(`SELECT r.clip, r.tag, t.kind, t.series, r.seen, r.title, r.image, r.count, r.better, r.created_at AS at FROM tag_reports r
            JOIN clip_tags t ON t.clip = r.clip AND t.tag = r.tag AND t.status = 'accepted' WHERE r.decided_at IS NULL ORDER BY r.count DESC, r.created_at LIMIT 200`).all<ReportRow>(),
        listParts(db),
    ]);
    return { waiting: waiting.results, accepted: accepted.results, count: total?.count ?? 0, reports: reports.results, parts };
}

/** Pareil pour un passage. */
export async function moderateParts(request: Request, action: string | undefined, env: ReadyEnv): Promise<Response> {
    if (request.method !== 'POST') return fail(405, 'method');
    await prepare(env.DB);
    if (!await decidePart(env, action, await readJson(request, 1_000))) return fail(404, 'missing');
    await kept.refresh(env.DB);
    return json({ ok: true });
}

/** L'administrateur accepte (en corrigeant le nom ou la catégorie s'il veut), refuse, ou retire une étiquette acceptée. */
export async function moderateTags(request: Request, action: string | undefined, env: ReadyEnv): Promise<Response> {
    const db = env.DB;
    await prepare(db);
    if (request.method === 'GET') return json(await listAll(db));
    if (request.method !== 'POST') return fail(405, 'method');
    const body = await readJson(request, 100_000);
    const clip = parseClip(body?.clip);
    const items = Array.isArray(body?.tags) ? body.tags as { tag?: unknown; name?: unknown; kind?: unknown; work?: unknown }[] : [];
    if (!clip || !items.length || items.length > 100 || !items.every(item => item && typeof item.tag === 'string')) return fail(400, 'invalid');
    if (action === 'accept') {
        const fixed = items.map(item => ({ tag: String(item.tag), name: parseTag(item.name), kind: item.kind, series: item.kind === 'studio' ? item.work ?? '' : null }));
        if (!fixed.every(({ name, kind }) => name && isGroup(kind))) return fail(400, 'name');
        if (!fixed.every(({ series }) => !series || parseWork(series))) return fail(400, 'work');
        await db.batch(fixed.flatMap(({ tag, name, kind, series }) => [
            // Corrigée vers un nom que ce clip a déjà : les deux n'en font plus qu'une.
            ...(name === tag ? [] : [db.prepare("DELETE FROM clip_tags WHERE clip = ?1 AND tag = ?2 AND EXISTS (SELECT 1 FROM clip_tags WHERE clip = ?1 AND tag = ?3 AND status = 'waiting')").bind(clip, name, tag)]),
            db.prepare("UPDATE clip_tags SET tag = ?1, kind = ?2, status = 'accepted', decided_at = ?3, series = COALESCE(?6, series) WHERE clip = ?4 AND tag = ?5 AND status = 'waiting'").bind(name, kind, now(), clip, tag, series),
        ]));
    } else if (action === 'refuse' || action === 'replace') {
        if (action === 'replace') {
            // Le bon nom prend la place du faux, sur les mêmes clips.
            const fixed = items.map(item => ({ tag: String(item.tag), name: parseStudio(item.name) }));
            if (!fixed.every(({ tag, name }) => name && name !== tag)) return fail(400, 'name');
            await db.batch(fixed.map(({ tag, name }) => db.prepare(`INSERT OR REPLACE INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
                SELECT clip, ?1, kind, status, NULL, series, title, image, created_at, ?2 FROM clip_tags WHERE clip = ?3 AND tag = ?4 AND status = 'accepted' AND kind = 'studio'`).bind(name, now(), clip, tag)));
        }
        await db.batch(items.flatMap(({ tag }) => [
            // Un studio accepté depuis plusieurs clips de la même saison en part d'un coup.
            db.prepare(`UPDATE clip_tags SET status = 'refused', decided_at = ?1 WHERE tag = ?3 AND (clip = ?2 OR (status = 'accepted' AND kind = 'studio' AND series <> ''
                AND series = (SELECT series FROM clip_tags WHERE clip = ?2 AND tag = ?3 AND status = 'accepted')))`).bind(now(), clip, tag),
            db.prepare("DELETE FROM tag_reports WHERE tag = ?1 AND NOT EXISTS (SELECT 1 FROM clip_tags t WHERE t.clip = tag_reports.clip AND t.tag = ?1 AND t.status = 'accepted')").bind(tag),
        ]));
    } else if (action === 'keep') {
        // Les prochains signalements sont ignorés un moment.
        await db.batch(items.map(({ tag }) => db.prepare('UPDATE tag_reports SET decided_at = ? WHERE clip = ? AND tag = ?').bind(now(), clip, tag)));
        return json({ ok: true });
    } else {
        return fail(404, 'missing');
    }
    await kept.refresh(db);
    return json({ ok: true });
}

/** Toutes les 15 minutes (voir worker.ts). */
export async function cleanTags({ DB: db }: { DB?: Database }): Promise<void> {
    if (!db) return;
    await prepare(db);
    await db.batch(['clip_tags WHERE status = \'refused\' AND', 'tag_reports WHERE'].map(from => db.prepare(`DELETE FROM ${from} decided_at < ?`).bind(now() - REFUSED_SECONDS)));
}
