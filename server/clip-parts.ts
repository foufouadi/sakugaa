/**
 * Qui a animé quel passage d'un clip, proposé par les visiteurs et validé dans /admin. Les passages acceptés s'affichent
 * sous la vidéo, avec ceux des commentaires de Sakugabooru (lib/credits.ts).
 */
import { parseLine } from '../lib/account-rules';
import { NOTE_MAX, parsePart, parseTag } from '../lib/clip-tags';
import type { Database, ReadyEnv } from './env';
import { fail, json } from './http';
import { now } from './session';

/** Passages en attente au plus, dont ceux envoyés sans compte, et par compte. */
const MAX_QUEUE = 500;
const MAX_OPEN_QUEUE = 250;
const MAX_MINE = 30;
const LISTED = 60;

export const PARTS_TABLE = `CREATE TABLE IF NOT EXISTS clip_parts (id INTEGER PRIMARY KEY, clip INTEGER NOT NULL, artist TEXT NOT NULL, start REAL NOT NULL, stop REAL NOT NULL,
    note TEXT NOT NULL, status TEXT NOT NULL, user_id TEXT REFERENCES users(id) ON DELETE SET NULL, title TEXT NOT NULL, image TEXT NOT NULL, created_at INTEGER NOT NULL, decided_at INTEGER)`;

interface Sent { clip: number; title: string; image: string; userId: string | null; body: Record<string, unknown> | null }

/** Ce qui ne va pas, ou le passage à enregistrer. */
export async function proposePart(db: Database, { clip, title, image, userId, body }: Sent, withinDay: () => Promise<boolean>): Promise<Response> {
    const [artist, part, note] = [parseTag(body?.artist), parsePart(body?.start, body?.stop), parseLine(body?.note, NOTE_MAX)];
    if (!artist || !part || note === null) return fail(400, 'invalid');
    const used = await db.prepare("SELECT COUNT(*) AS waiting, COALESCE(SUM(user_id IS ?), 0) AS mine FROM clip_parts WHERE status = 'waiting'").bind(userId).first<{ waiting: number; mine: number }>();
    if (used && used.mine >= (userId ? MAX_MINE : MAX_OPEN_QUEUE)) return userId ? fail(409, 'waiting') : fail(503, 'full');
    if (used && used.waiting >= MAX_QUEUE) return fail(503, 'full');
    if (!await withinDay()) return fail(429, 'day');
    await db.prepare("INSERT INTO clip_parts (clip, artist, start, stop, note, status, user_id, title, image, created_at) VALUES (?, ?, ?, ?, ?, 'waiting', ?, ?, ?, ?)")
        .bind(clip, artist, part.start, part.stop, note, userId, title, image, now()).run();
    return json({ ok: true });
}

export interface PartRow { id: number; clip: number; artist: string; start: number; stop: number; note: string; title: string; image: string; at: number; name: string | null }
export interface PartList { waiting: PartRow[]; accepted: PartRow[] }

export async function listParts(db: Database): Promise<PartList> {
    const rows = (status: string, at: string, order: string, limit: number) => db.prepare(`SELECT p.id, p.clip, p.artist, p.start, p.stop, p.note, p.title, p.image, u.name, ${at} AS at
        FROM clip_parts p LEFT JOIN users u ON u.id = p.user_id WHERE p.status = ? AND (p.status = 'accepted' OR COALESCE(u.banned, 0) = 0) ORDER BY ${order} LIMIT ?`).bind(status, limit).all<PartRow>();
    const [waiting, accepted] = await Promise.all([rows('waiting', 'p.created_at', 'p.id', MAX_QUEUE), rows('accepted', 'p.decided_at', 'p.decided_at DESC, p.id DESC', LISTED)]);
    return { waiting: waiting.results, accepted: accepted.results };
}

/** Accepte (en corrigeant le nom s'il le faut), ou efface. False : rien à changer. */
export async function decidePart(env: ReadyEnv, action: string | undefined, body: Record<string, unknown> | null): Promise<boolean> {
    const id = Number(body?.id);
    if (!Number.isInteger(id)) return false;
    if (action === 'refuse') return (await env.DB.prepare('DELETE FROM clip_parts WHERE id = ?').bind(id).run()).meta.changes > 0;
    const artist = parseTag(body?.name);
    return action === 'accept' && artist !== null
        && (await env.DB.prepare("UPDATE clip_parts SET artist = ?, status = 'accepted', decided_at = ? WHERE id = ? AND status = 'waiting'").bind(artist, now(), id).run()).meta.changes > 0;
}
