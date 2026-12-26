/**
 * Calages de la comparaison. Ils sont calculés dans le navigateur des visiteurs : le serveur ne peut
 * pas savoir si un résultat est vrai. Le premier trouvé sert tout de suite aux autres, et le navigateur
 * d'un autre visiteur le refait sans le faire attendre. Il est confirmé quand deux connexions trouvent
 * le même, ou quand il est vérifié à la main dans /admin.
 */
import { MATCH_VERSION, PAIR, parseFixes, parseRecord, parseWrongFrame, sameRecord, type MatchRecord, type SentFix, type WrongFrame } from '../lib/match-record';
import { rateLimitKey } from '../lib/rate-limit';
import { hmac } from './crypto';
import { allowed, isReady, type AccountEnv, type Database } from './env';
import { fail, json, readJson } from './http';
import { currentUser } from './session';

const ROUTE = /^\/api\/match(\/feedback)?$/;
const MAX_BODY = 400_000;
/** Part des ouvertures où le navigateur refait la recherche en silence, pour vérifier un calage déjà confirmé. */
const RECHECK = 0.05;
/** Propositions gardées au plus pour une paire. */
const MAX_PROPOSALS = 8;
/** Propositions et avis, avec leurs empreintes, sont effacés après ce temps. */
const KEEP_SECONDS = 30 * 86_400;
const MAX_LISTED = 100;
/** Images qu'une même connexion peut signaler pour une paire. */
const MAX_WRONG = 30;

type Clips = [number, number];
const now = () => Math.floor(Date.now() / 1000);

/** Créées au premier besoin : rien à lancer à la mise en ligne. */
// Un booléen, pas une promesse : sur Workers, une promesse créée par une requête ne peut pas être attendue par une autre.
let ready = false;
function prepare(db: Database): Promise<unknown> {
    if (ready) return Promise.resolve();
    return db.batch([
        // « verified » : contrôlé à la main. « doubted » : une vérification au hasard a trouvé autre chose.
        db.prepare(`CREATE TABLE IF NOT EXISTS matches (pair TEXT PRIMARY KEY, left_id INTEGER NOT NULL, right_id INTEGER NOT NULL, version INTEGER NOT NULL,
            result TEXT NOT NULL, verified INTEGER NOT NULL DEFAULT 0, doubted INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL) WITHOUT ROWID`),
        // « voter » : empreinte de la connexion, différente pour chaque paire.
        db.prepare(`CREATE TABLE IF NOT EXISTS match_proposals (pair TEXT NOT NULL, voter TEXT NOT NULL, version INTEGER NOT NULL, result TEXT NOT NULL,
            at INTEGER NOT NULL, PRIMARY KEY (pair, voter)) WITHOUT ROWID`),
        db.prepare(`CREATE TABLE IF NOT EXISTS match_feedback (pair TEXT NOT NULL, voter TEXT NOT NULL, left_id INTEGER NOT NULL, right_id INTEGER NOT NULL,
            good INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (pair, voter)) WITHOUT ROWID`),
        // Images où le dessin n'est pas le bon.
        db.prepare(`CREATE TABLE IF NOT EXISTS match_wrong (pair TEXT NOT NULL, voter TEXT NOT NULL, frame INTEGER NOT NULL, drawing INTEGER NOT NULL,
            time REAL NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (pair, voter, frame)) WITHOUT ROWID`),
        // Calage choisi à la main : les images visées, et le résultat complet qui en découle.
        db.prepare(`CREATE TABLE IF NOT EXISTS match_fixes (pair TEXT NOT NULL, voter TEXT NOT NULL, fixes TEXT NOT NULL, result TEXT NOT NULL,
            at INTEGER NOT NULL, PRIMARY KEY (pair, voter)) WITHOUT ROWID`),
        // Qui a ouvert quelle comparaison : une ligne par connexion, pour compter des personnes.
        db.prepare(`CREATE TABLE IF NOT EXISTS match_opens (pair TEXT NOT NULL, voter TEXT NOT NULL, left_id INTEGER NOT NULL, right_id INTEGER NOT NULL,
            at INTEGER NOT NULL, PRIMARY KEY (pair, voter)) WITHOUT ROWID`),
    ]).then(() => { ready = true; });
}

interface Stored { result: string; verified: number }
const stored = (db: Database, pair: string) =>
    db.prepare('SELECT result, verified FROM matches WHERE pair = ? AND (verified = 1 OR version = ?)').bind(pair, MATCH_VERSION).first<Stored>();

const voterOf = (request: Request, env: AccountEnv, pair: string) => hmac(env.ACCOUNT_KEY ?? 'sakugaa', `match|${pair}|${rateLimitKey(request)}`);

export function parseClips(value: unknown): Clips | null {
    if (!Array.isArray(value) || value.length !== 2) return null;
    const [left, right] = value.map(Number) as Clips;
    return [left, right].every(id => Number.isInteger(id) && id > 0 && id < 1e9) ? [left, right] : null;
}

/** Un calage vérifié à la main n'est remplacé que par un autre calage vérifié à la main. */
const store = (db: Database, pair: string, [left, right]: Clips, result: MatchRecord, verified: 0 | 1) => db.prepare(`
    INSERT INTO matches (pair, left_id, right_id, version, result, verified, doubted, at) VALUES (?, ?, ?, ?, ?, ?, 0, ?)
    ON CONFLICT (pair) DO UPDATE SET left_id = excluded.left_id, right_id = excluded.right_id, version = excluded.version, result = excluded.result,
        verified = excluded.verified, doubted = 0, at = excluded.at WHERE excluded.verified = 1 OR matches.verified = 0`)
    .bind(pair, left, right, MATCH_VERSION, JSON.stringify(result), verified, now());

/** Peut servir aux autres sans être confirmé : un calage trouvé, sur deux vidéos lues image par image. « Rien trouvé » peut venir d'un navigateur en panne. */
const isServable = (record: MatchRecord) => ('still' in record ? record.still.time !== null : Boolean(record.pieces && record.fps));

/** Calages pas encore confirmés : le sien s'il existe, sinon le premier trouvé par quelqu'un d'autre. */
async function unconfirmed(db: Database, pair: string, voter: string): Promise<{ result: MatchRecord | null; own: boolean; count: number }> {
    const { results } = await db.prepare('SELECT voter, result FROM match_proposals WHERE pair = ? AND version = ? ORDER BY at')
        .bind(pair, MATCH_VERSION).all<{ voter: string; result: string }>();
    const rows = results.map(row => ({ voter: row.voter, record: JSON.parse(row.result) as MatchRecord }));
    const own = rows.find(row => row.voter === voter);
    return { result: (own ?? rows.find(row => isServable(row.record)))?.record ?? null, own: Boolean(own), count: rows.length };
}

/** « check » : le résultat s'affiche tout de suite, et ce navigateur le refait en silence pour le vérifier. */
async function read(voter: string, pair: string, db: Database): Promise<Response> {
    const row = await stored(db, pair);
    if (row) return json({ result: JSON.parse(row.result), check: !row.verified && Math.random() < RECHECK });
    const { result, own, count } = await unconfirmed(db, pair, voter);
    return json({ result, check: Boolean(result) && !own && count < MAX_PROPOSALS });
}

/** Compte cette connexion parmi celles qui ont ouvert la comparaison, sauf celle de l'administrateur. */
async function countOpen(request: Request, voter: string, pair: string, clips: Clips | null, env: AccountEnv, db: Database): Promise<void> {
    if (!clips || !await allowed(env.ACCOUNT_LIMIT, `match-open:${rateLimitKey(request)}`)) return;
    if (isReady(env) && (await currentUser(request, env))?.admin) return;
    await db.prepare('INSERT INTO match_opens (pair, voter, left_id, right_id, at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (pair, voter) DO UPDATE SET at = excluded.at')
        .bind(pair, voter, ...clips, now()).run();
}

async function propose(request: Request, pair: string, clips: Clips, result: MatchRecord, env: AccountEnv, db: Database): Promise<Response> {
    const accepted = await stored(db, pair);
    if (accepted) {
        if (!accepted.verified && !sameRecord(JSON.parse(accepted.result), result)) await db.prepare('UPDATE matches SET doubted = 1 WHERE pair = ?').bind(pair).run();
        return json({ ok: true });
    }
    const voter = await voterOf(request, env, pair);
    const { results } = await db.prepare('SELECT voter, result FROM match_proposals WHERE pair = ? AND version = ?').bind(pair, MATCH_VERSION).all<{ voter: string; result: string }>();
    const others = results.filter(row => row.voter !== voter);
    if (others.some(row => sameRecord(JSON.parse(row.result), result))) {
        await db.batch([store(db, pair, clips, result, 0), db.prepare('DELETE FROM match_proposals WHERE pair = ?').bind(pair)]);
    } else if (others.length < MAX_PROPOSALS) {
        await db.prepare('INSERT OR REPLACE INTO match_proposals (pair, voter, version, result, at) VALUES (?, ?, ?, ?, ?)')
            .bind(pair, voter, MATCH_VERSION, JSON.stringify(result), now()).run();
    }
    return json({ ok: true });
}

/** Répond à /api/match ; null pour tout le reste du site. */
export async function matchResponse(request: Request, url: URL, env: AccountEnv): Promise<Response | null> {
    const route = url.pathname.match(ROUTE);
    if (!route) return null;
    if (!env.DB) return fail(503, 'unavailable');
    const feedback = Boolean(route[1]);
    try {
        if (request.method === 'GET' && !feedback) {
            const pair = url.searchParams.get('pair') ?? '';
            if (!PAIR.test(pair)) return fail(400, 'invalid');
            await prepare(env.DB);
            const voter = await voterOf(request, env, pair);
            const clips = parseClips(url.searchParams.get('clips')?.split('-'));
            const [response] = await Promise.all([
                read(voter, pair, env.DB),
                countOpen(request, voter, pair, clips, env, env.DB).catch(error => console.error('Ouvertures', error instanceof Error ? error.message : error)),
            ]);
            return response;
        }
        if (request.method !== 'POST') return fail(405, 'method');
        if (request.headers.get('origin') !== url.origin) return fail(403, 'origin');
        if (!await allowed(env.ACCOUNT_LIMIT, `match:${rateLimitKey(request)}`)) return fail(429, 'slow');
        const body = await readJson(request, MAX_BODY);
        const clips = parseClips(body?.clips);
        if (!body || typeof body.pair !== 'string' || !PAIR.test(body.pair) || !clips) return fail(400, 'invalid');
        await prepare(env.DB);
        if (feedback) {
            if (typeof body.good !== 'boolean') return fail(400, 'invalid');
            const voter = await voterOf(request, env, body.pair);
            const statements = [env.DB.prepare('INSERT OR REPLACE INTO match_feedback (pair, voter, left_id, right_id, good, at) VALUES (?, ?, ?, ?, ?, ?)')
                .bind(body.pair, voter, ...clips, body.good ? 1 : 0, now())];
            const wrong = body.good ? null : parseWrongFrame(body.wrong);
            if (wrong) {
                statements.push(env.DB.prepare(`INSERT OR REPLACE INTO match_wrong (pair, voter, frame, drawing, time, at)
                    SELECT ?1, ?2, ?3, ?4, ?5, ?6 WHERE (SELECT COUNT(*) FROM match_wrong WHERE pair = ?1 AND voter = ?2) < ?7`)
                    .bind(body.pair, voter, wrong.frame, wrong.drawing, wrong.time, now(), MAX_WRONG));
            }
            const fixes = body.good ? null : parseFixes(body.fixes);
            const corrected = fixes && parseRecord(body.result);
            if (fixes && corrected && 'pieces' in corrected && corrected.pieces) {
                statements.push(env.DB.prepare('INSERT OR REPLACE INTO match_fixes (pair, voter, fixes, result, at) VALUES (?, ?, ?, ?, ?)')
                    .bind(body.pair, voter, JSON.stringify(fixes), JSON.stringify(corrected), now()));
            }
            await env.DB.batch(statements);
            return json({ ok: true });
        }
        const result = parseRecord(body.result);
        return result ? await propose(request, body.pair, clips, result, env, env.DB) : fail(400, 'invalid');
    } catch (error) {
        console.error('Calages', error instanceof Error ? error.message : 'erreur inconnue');
        return fail(500, 'server');
    }
}

export interface MatchToCheck { pair: string; leftId: number; rightId: number; good: number; bad: number; doubted: number; verified: number; last: number; wrong: (WrongFrame & { votes: number })[]; proposed: { voter: string; fixes: SentFix[] }[] }
/** Résultats pas encore confirmés de chaque paire. « sure » : sans ceux qui n'ont rien trouvé. */
const FOUND = `SELECT pair, COUNT(*) AS n, SUM(result NOT LIKE '%"pieces":null%' AND result NOT LIKE '%"time":null%') AS sure, MAX(at) AS last
    FROM match_proposals WHERE version = ?1 GROUP BY pair`;

/** « once » : calculé par une seule personne. « split » : plusieurs résultats différents. « none » : ouverte, mais aucun calage gardé. */
export interface MatchUse { pair: string; leftId: number | null; rightId: number | null; people: number; state: 'verified' | 'confirmed' | 'once' | 'split' | 'none'; last: number }
export interface MatchOverview { list: MatchToCheck[]; all: MatchUse[]; accepted: number; verified: number; waiting: number }

/** Pour /admin : calages critiqués ou mis en doute, les plus critiqués d'abord. */
export async function matchesToCheck(db: Database): Promise<MatchOverview> {
    await prepare(db);
    const [list, counts, waiting, wrong, proposed, all] = await Promise.all([
        db.prepare(`
            WITH votes AS (SELECT pair, MAX(left_id) AS l, MAX(right_id) AS r, SUM(good) AS good, SUM(1 - good) AS bad, MAX(at) AS last FROM match_feedback GROUP BY pair)
            SELECT v.pair, v.l AS leftId, v.r AS rightId, v.good, v.bad, COALESCE(m.doubted, 0) AS doubted, COALESCE(m.verified, 0) AS verified, v.last
                FROM votes v LEFT JOIN matches m ON m.pair = v.pair WHERE v.bad > 0
            UNION ALL
            SELECT m.pair, m.left_id, m.right_id, COALESCE(v.good, 0), 0, 1, m.verified, m.at
                FROM matches m LEFT JOIN votes v ON v.pair = m.pair WHERE m.doubted = 1 AND COALESCE(v.bad, 0) = 0
            UNION ALL
            SELECT f.pair, o.l, o.r, COALESCE(v.good, 0), 0, 1, 0, f.last
                FROM (${FOUND}) f JOIN (SELECT pair, MAX(left_id) AS l, MAX(right_id) AS r FROM match_opens GROUP BY pair) o ON o.pair = f.pair
                LEFT JOIN votes v ON v.pair = f.pair WHERE f.sure > 1 AND COALESCE(v.bad, 0) = 0 AND f.pair NOT IN (SELECT pair FROM matches WHERE doubted = 1)
            ORDER BY 5 DESC, 8 DESC LIMIT ?2`).bind(MATCH_VERSION, MAX_LISTED).all<Omit<MatchToCheck, 'wrong' | 'proposed'>>(),
        db.prepare('SELECT COUNT(*) AS accepted, COALESCE(SUM(verified), 0) AS verified FROM matches').first<{ accepted: number; verified: number }>(),
        db.prepare('SELECT COUNT(DISTINCT pair) AS waiting FROM match_proposals').first<{ waiting: number }>(),
        db.prepare('SELECT pair, frame, MAX(drawing) AS drawing, MAX(time) AS time, COUNT(*) AS votes FROM match_wrong GROUP BY pair, frame ORDER BY frame LIMIT ?').bind(MAX_LISTED * MAX_WRONG)
            .all<WrongFrame & { pair: string; votes: number }>(),
        db.prepare('SELECT pair, voter, fixes FROM match_fixes ORDER BY at DESC LIMIT ?').bind(MAX_LISTED).all<{ pair: string; voter: string; fixes: string }>(),
        db.prepare(`
            WITH opened AS (SELECT pair, MAX(left_id) AS l, MAX(right_id) AS r, COUNT(*) AS people, MAX(at) AS last FROM match_opens GROUP BY pair),
                found AS (${FOUND}),
                pairs AS (SELECT pair FROM opened UNION SELECT pair FROM found UNION SELECT pair FROM matches)
            SELECT p.pair, COALESCE(m.left_id, o.l) AS leftId, COALESCE(m.right_id, o.r) AS rightId, COALESCE(o.people, 0) AS people,
                CASE WHEN m.verified = 1 THEN 'verified' WHEN m.version = ?1 THEN 'confirmed' WHEN f.sure > 1 THEN 'split' WHEN f.n > 0 THEN 'once' ELSE 'none' END AS state,
                MAX(COALESCE(o.last, 0), COALESCE(f.last, 0), COALESCE(m.at, 0)) AS last
            FROM pairs p LEFT JOIN opened o ON o.pair = p.pair LEFT JOIN found f ON f.pair = p.pair LEFT JOIN matches m ON m.pair = p.pair
            ORDER BY people DESC, last DESC LIMIT ?2`).bind(MATCH_VERSION, MAX_LISTED).all<MatchUse>(),
    ]);
    return { list: list.results.map(row => ({
        ...row,
        wrong: wrong.results.filter(({ pair }) => pair === row.pair),
        proposed: proposed.results.filter(({ pair }) => pair === row.pair).map(({ voter, fixes }) => ({ voter, fixes: parseFixes(JSON.parse(fixes)) ?? [] })),
    })), all: all.results, accepted: counts?.accepted ?? 0, verified: counts?.verified ?? 0, waiting: waiting?.waiting ?? 0 };
}

const TEMPORARY = ['match_proposals', 'match_feedback', 'match_wrong', 'match_fixes'];
/** Ce qui s'efface avec le temps. Les ouvertures, elles, restent quand un calage est décidé. */
const forget = (db: Database, pair: string) => TEMPORARY.map(table => db.prepare(`DELETE FROM ${table} WHERE pair = ?`).bind(pair));

/** Décision prise à la main : ces deux vidéos ne vont pas ensemble. */
export async function refuseMatch(db: Database, pair: string, clips: Clips): Promise<void> {
    await prepare(db);
    await db.batch([store(db, pair, clips, { pieces: null }, 1), ...forget(db, pair)]);
}

/** Le calage gardé est oublié : la recherche repart de zéro chez les prochains visiteurs. */
export async function redoMatch(db: Database, pair: string): Promise<void> {
    await prepare(db);
    await db.batch([db.prepare('DELETE FROM matches WHERE pair = ?').bind(pair), ...forget(db, pair)]);
}

/** Le calage affiché ici est bon : les avis sont effacés, et il n'est plus remis en cause. False s'il n'y en a aucun. */
export async function keepMatch(request: Request, env: AccountEnv, db: Database, pair: string, clips: Clips): Promise<boolean> {
    await prepare(db);
    const row = await stored(db, pair);
    // Pas encore confirmé : c'est celui que read() vient de montrer.
    const result = row ? JSON.parse(row.result) as MatchRecord : (await unconfirmed(db, pair, await voterOf(request, env, pair))).result;
    if (!result) return false;
    await db.batch([store(db, pair, clips, result, 1), ...forget(db, pair)]);
    return true;
}

/** La correction d'un visiteur devient le calage de tout le monde. */
export async function acceptFix(db: Database, pair: string, clips: Clips, voter: string): Promise<boolean> {
    await prepare(db);
    const row = await db.prepare('SELECT result FROM match_fixes WHERE pair = ? AND voter = ?').bind(pair, voter).first<{ result: string }>();
    const record = row && parseRecord(JSON.parse(row.result));
    if (!record) return false;
    await db.batch([store(db, pair, clips, record, 1), ...forget(db, pair)]);
    return true;
}

/** Efface les vieilles empreintes (toutes les 15 minutes, voir worker.ts). */
export async function cleanMatches(env: AccountEnv): Promise<void> {
    const db = env.DB;
    if (!db) return;
    await prepare(db);
    await db.batch([...TEMPORARY, 'match_opens'].map(table => db.prepare(`DELETE FROM ${table} WHERE at < ?`).bind(now() - KEEP_SECONDS)));
}
