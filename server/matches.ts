/**
 * Calages de la comparaison, calculés dans le navigateur des visiteurs. L'algorithme donne toujours la
 * même réponse : la première analyse est gardée et sert à tout le monde. Ce sont les visiteurs, en
 * répondant « Yes » ou « No », puis /admin, qui disent si elle est juste.
 */
import { MATCH_VERSION, PAIR, parseFixes, parseRecord, parseWrongFrame, sameRecord, type MatchRecord, type SentFix, type WrongFrame } from '../lib/match-record';
import { rateLimitKey } from '../lib/rate-limit';
import { hmac } from './crypto';
import { withinBudget } from './day-budget';
import { allowed, isReady, type AccountEnv, type Database } from './env';
import { fail, json, readJson } from './http';
import { currentUser } from './session';

const ROUTE = /^\/api\/match(\/feedback)?$/;
const MAX_BODY = 400_000;
/** Réponses « Yes », sans aucun « No », pour qu'un calage soit vérifié. */
const ENOUGH_GOOD = 2;
/** Propositions gardées au plus pour une paire. */
const MAX_PROPOSALS = 8;
/** Propositions et avis, avec leurs empreintes, sont effacés après ce temps. */
const KEEP_SECONDS = 30 * 86_400;
const MAX_LISTED = 500;
/** Images qu'une même connexion peut signaler pour une paire. */
const MAX_WRONG = 30;
/** Place d'une réponse « Yes » ou « No », avec l'image signalée. */
const ANSWER_BYTES = 300;

type Clips = [number, number];
const now = () => Math.floor(Date.now() / 1000);

/** Créées au premier besoin : rien à lancer à la mise en ligne. */
// Un booléen, pas une promesse : sur Workers, une promesse créée par une requête ne peut pas être attendue par une autre.
let ready = false;
function prepare(db: Database): Promise<unknown> {
    if (ready) return Promise.resolve();
    return db.batch([
        // « verified » : contrôlé à la main. « doubted » ne sert plus.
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
        // Vérifié par les visiteurs : gardé sans empreinte, donc encore vrai quand leurs réponses sont effacées.
        db.prepare('CREATE TABLE IF NOT EXISTS match_checked (pair TEXT PRIMARY KEY, version INTEGER NOT NULL) WITHOUT ROWID'),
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

/** Le premier calage reste, sauf si la recherche a changé depuis. Vérifié à la main, seul un autre choix à la main le remplace. */
const store = (db: Database, pair: string, [left, right]: Clips, result: MatchRecord, verified: 0 | 1) => db.prepare(`
    INSERT INTO matches (pair, left_id, right_id, version, result, verified, doubted, at) VALUES (?, ?, ?, ?, ?, ?, 0, ?)
    ON CONFLICT (pair) DO UPDATE SET left_id = excluded.left_id, right_id = excluded.right_id, version = excluded.version, result = excluded.result,
        verified = excluded.verified, doubted = 0, at = excluded.at WHERE excluded.verified = 1 OR (matches.verified = 0 AND matches.version <> excluded.version)`)
    .bind(pair, left, right, MATCH_VERSION, JSON.stringify(result), verified, now());

/** Un calage trouvé, sur deux vidéos lues image par image. « Rien trouvé » peut venir d'un navigateur en panne : il en faut deux. */
const isServable = (record: MatchRecord) => ('still' in record ? record.still.time !== null : Boolean(record.pieces && record.fps));

/** Analyses pas encore gardées : la première qui a trouvé un calage, sinon la réponse de cette connexion, pour ne pas la recalculer. */
async function waitingResult(db: Database, pair: string, voter: string): Promise<MatchRecord | null> {
    const { results } = await db.prepare('SELECT voter, result FROM match_proposals WHERE pair = ? AND version = ? ORDER BY at')
        .bind(pair, MATCH_VERSION).all<{ voter: string; result: string }>();
    const rows = results.map(row => ({ voter: row.voter, record: JSON.parse(row.result) as MatchRecord }));
    return (rows.find(row => isServable(row.record)) ?? rows.find(row => row.voter === voter))?.record ?? null;
}

const keep = (db: Database, pair: string, clips: Clips, result: MatchRecord) =>
    db.batch([store(db, pair, clips, result, 0), db.prepare('DELETE FROM match_proposals WHERE pair = ?').bind(pair)]);

async function read(voter: string, pair: string, clips: Clips | null, db: Database): Promise<Response> {
    const row = await stored(db, pair);
    if (row) return json({ result: JSON.parse(row.result) });
    const result = await waitingResult(db, pair, voter);
    // Analyse d'avant, qui attendait encore une deuxième personne.
    if (result && clips && isServable(result)) await keep(db, pair, clips, result);
    return json({ result });
}

/** Compte cette connexion parmi celles qui ont ouvert la comparaison, sauf celle de l'administrateur. Seulement pour une paire déjà dans /admin. */
async function countOpen(request: Request, voter: string, pair: string, clips: Clips | null, env: AccountEnv, db: Database): Promise<void> {
    if (!clips || !await allowed(env.ACCOUNT_LIMIT, `match-open:${rateLimitKey(request)}`)) return;
    if (isReady(env) && (await currentUser(request, env))?.admin) return;
    await db.prepare(`INSERT INTO match_opens (pair, voter, left_id, right_id, at) SELECT ?1, ?2, ?3, ?4, ?5
        WHERE EXISTS (SELECT 1 FROM matches WHERE pair = ?1) OR EXISTS (SELECT 1 FROM match_proposals WHERE pair = ?1) OR EXISTS (SELECT 1 FROM match_feedback WHERE pair = ?1)
        ON CONFLICT (pair, voter) DO UPDATE SET at = excluded.at`).bind(pair, voter, ...clips, now()).run();
}

/** La première analyse qui trouve un calage est gardée. */
async function propose(request: Request, pair: string, clips: Clips, result: MatchRecord, env: AccountEnv, db: Database): Promise<Response> {
    if (await stored(db, pair)) return json({ ok: true });
    if (!await withinBudget(request, env, 'match', JSON.stringify(result).length)) return fail(429, 'full');
    const voter = await voterOf(request, env, pair);
    const { results } = await db.prepare('SELECT voter, result FROM match_proposals WHERE pair = ? AND version = ?').bind(pair, MATCH_VERSION).all<{ voter: string; result: string }>();
    const others = results.filter(row => row.voter !== voter);
    if (isServable(result) || others.some(row => sameRecord(JSON.parse(row.result), result))) await keep(db, pair, clips, result);
    else if (others.length < MAX_PROPOSALS) {
        await db.prepare('INSERT OR REPLACE INTO match_proposals (pair, voter, version, result, at) VALUES (?, ?, ?, ?, ?)')
            .bind(pair, voter, MATCH_VERSION, JSON.stringify(result), now()).run();
    }
    // À l'ouverture, cette paire n'était pas encore connue.
    await countOpen(request, voter, pair, clips, env, db);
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
                read(voter, pair, clips, env.DB),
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
            const fixes = body.good ? null : parseFixes(body.fixes);
            const corrected = fixes && parseRecord(body.result);
            const correction = fixes && corrected && 'pieces' in corrected && corrected.pieces ? [JSON.stringify(fixes), JSON.stringify(corrected)] as const : null;
            if (!await withinBudget(request, env, 'match', ANSWER_BYTES + (correction?.join('').length ?? 0))) return fail(429, 'full');
            const statements = [env.DB.prepare('INSERT OR REPLACE INTO match_feedback (pair, voter, left_id, right_id, good, at) VALUES (?, ?, ?, ?, ?, ?)')
                .bind(body.pair, voter, ...clips, body.good ? 1 : 0, now())];
            const wrong = body.good ? null : parseWrongFrame(body.wrong);
            if (wrong) {
                statements.push(env.DB.prepare(`INSERT OR REPLACE INTO match_wrong (pair, voter, frame, drawing, time, at)
                    SELECT ?1, ?2, ?3, ?4, ?5, ?6 WHERE (SELECT COUNT(*) FROM match_wrong WHERE pair = ?1 AND voter = ?2) < ?7`)
                    .bind(body.pair, voter, wrong.frame, wrong.drawing, wrong.time, now(), MAX_WRONG));
            }
            if (correction) {
                statements.push(env.DB.prepare('INSERT OR REPLACE INTO match_fixes (pair, voter, fixes, result, at) VALUES (?, ?, ?, ?, ?)')
                    .bind(body.pair, voter, ...correction, now()));
            }
            statements.push(body.good
                ? env.DB.prepare(`INSERT OR REPLACE INTO match_checked (pair, version) SELECT ?1, ?2
                    WHERE (SELECT SUM(good) FROM match_feedback WHERE pair = ?1) >= ?3 AND (SELECT SUM(1 - good) FROM match_feedback WHERE pair = ?1) = 0`)
                    .bind(body.pair, MATCH_VERSION, ENOUGH_GOOD)
                : env.DB.prepare('DELETE FROM match_checked WHERE pair = ?').bind(body.pair));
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

/** « flagged » : quelqu'un a dit « No ». « checked » : assez de « Yes », ou validé dans /admin. « pending » : analysé, sans assez de réponses. */
export type MatchState = 'flagged' | 'pending' | 'checked';
export interface MatchRow {
    pair: string;
    /** Null pour les analyses d'avant le 27 décembre 2026, tant que personne ne les a rouvertes. */
    leftId: number | null;
    rightId: number | null;
    state: MatchState;
    /** Validé à la main. */
    verified: number;
    /** L'analyse n'a trouvé aucun calage. */
    empty: number;
    people: number;
    good: number;
    bad: number;
    last: number;
    wrong: (WrongFrame & { votes: number })[];
    proposed: { voter: string; fixes: SentFix[] }[];
}

const isEmpty = (result: string) => `(${result} LIKE '%"pieces":null%' OR ${result} LIKE '%"time":null%')`;

/** Pour /admin : toutes les comparaisons analysées, celles qu'on critique d'abord, puis les plus ouvertes. */
export async function listMatches(db: Database): Promise<{ rows: MatchRow[] }> {
    await prepare(db);
    const [list, wrong, proposed] = await Promise.all([
        db.prepare(`
            WITH votes AS (SELECT pair, MAX(left_id) AS l, MAX(right_id) AS r, SUM(good) AS good, SUM(1 - good) AS bad, MAX(at) AS last FROM match_feedback GROUP BY pair),
                opened AS (SELECT pair, MAX(left_id) AS l, MAX(right_id) AS r, COUNT(*) AS people, MAX(at) AS last FROM match_opens GROUP BY pair),
                waiting AS (SELECT pair, MIN(${isEmpty('result')}) AS empty, MAX(at) AS last FROM match_proposals WHERE version = ?1 GROUP BY pair),
                kept AS (SELECT * FROM matches WHERE verified = 1 OR version = ?1),
                pairs AS (SELECT pair FROM votes UNION SELECT pair FROM waiting UNION SELECT pair FROM kept)
            SELECT p.pair, COALESCE(k.left_id, v.l, o.l) AS leftId, COALESCE(k.right_id, v.r, o.r) AS rightId,
                CASE WHEN v.bad > 0 THEN 'flagged' WHEN k.verified = 1 OR c.pair IS NOT NULL OR v.good >= ?2 THEN 'checked' ELSE 'pending' END AS state,
                COALESCE(k.verified, 0) AS verified, COALESCE(${isEmpty('k.result')}, w.empty, 0) AS empty,
                COALESCE(o.people, 0) AS people, COALESCE(v.good, 0) AS good, COALESCE(v.bad, 0) AS bad,
                MAX(COALESCE(o.last, 0), COALESCE(v.last, 0), COALESCE(w.last, 0), COALESCE(k.at, 0)) AS last
            FROM pairs p LEFT JOIN votes v ON v.pair = p.pair LEFT JOIN opened o ON o.pair = p.pair LEFT JOIN waiting w ON w.pair = p.pair
                LEFT JOIN kept k ON k.pair = p.pair LEFT JOIN match_checked c ON c.pair = p.pair AND c.version = ?1
            ORDER BY bad DESC, people DESC, last DESC LIMIT ?3`).bind(MATCH_VERSION, ENOUGH_GOOD, MAX_LISTED).all<Omit<MatchRow, 'wrong' | 'proposed'>>(),
        db.prepare('SELECT pair, frame, MAX(drawing) AS drawing, MAX(time) AS time, COUNT(*) AS votes FROM match_wrong GROUP BY pair, frame ORDER BY frame LIMIT ?').bind(MAX_LISTED * MAX_WRONG)
            .all<WrongFrame & { pair: string; votes: number }>(),
        db.prepare('SELECT pair, voter, fixes FROM match_fixes ORDER BY at DESC LIMIT ?').bind(MAX_LISTED).all<{ pair: string; voter: string; fixes: string }>(),
    ]);
    return { rows: list.results.map(row => ({
        ...row,
        wrong: wrong.results.filter(({ pair }) => pair === row.pair),
        proposed: proposed.results.filter(({ pair }) => pair === row.pair).map(({ voter, fixes }) => ({ voter, fixes: parseFixes(JSON.parse(fixes)) ?? [] })),
    })) };
}

const TEMPORARY = ['match_proposals', 'match_feedback', 'match_wrong', 'match_fixes'];
/** Ce qui s'efface avec le temps. Les ouvertures, elles, restent quand un calage est décidé. */
const forget = (db: Database, pair: string) => [...TEMPORARY, 'match_checked'].map(table => db.prepare(`DELETE FROM ${table} WHERE pair = ?`).bind(pair));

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
    const result = row ? JSON.parse(row.result) as MatchRecord : await waitingResult(db, pair, await voterOf(request, env, pair));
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
