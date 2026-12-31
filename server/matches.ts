/**
 * Calages de la comparaison, calculés dans le navigateur des visiteurs. L'algorithme donne toujours la
 * même réponse : la première analyse est gardée et sert à tout le monde. Ce sont les visiteurs, en
 * répondant « Yes » ou « No », puis /admin, qui disent si elle est juste. Un visiteur peut aussi la corriger :
 * sa correction est montrée aux suivants, et gardée pour de bon quand deux autres personnes, de connexions différentes, répondent « Yes ».
 */
import { cachedFetch } from '../lib/edge-cache';
import { MATCH_VERSION, PAIR, parseFixes, parseRecord, parseWrongFrame, sameRecord, type MatchRecord, type SentFix, type WrongFrame } from '../lib/match-record';
import { rateLimitKey } from '../lib/rate-limit';
import { SOURCE_HEADERS } from '../lib/source-headers';
import { hmac } from './crypto';
import { withinBudget } from './day-budget';
import { allowed, isReady, type AccountEnv, type Database } from './env';
import { fail, json, readJson } from './http';
import { currentUser } from './session';

const ROUTE = /^\/api\/match(\/feedback)?$/;
const MAX_BODY = 400_000;
/** Réponses « Yes », de connexions différentes et sans aucun « No », pour qu'un calage soit vérifié, ou une correction gardée pour de bon. */
const ENOUGH_GOOD = 2;
/** Propositions gardées au plus pour une paire. */
const MAX_PROPOSALS = 8;
/** Propositions et avis, avec leurs empreintes, sont effacés après ce temps. */
const KEEP_SECONDS = 30 * 86_400;
const MAX_LISTED = 500;
/** Images qu'une même connexion peut signaler pour une paire. */
const MAX_WRONG = 30;
/** Personnes à qui une correction est montrée, au plus : si aucune ne répond, le calage d'avant revient. */
const MAX_SHOWN = 50;
/** Place d'une réponse « Yes » ou « No », avec l'image signalée. */
const ANSWER_BYTES = 300;
const MAX_TITLE = 200;

type Clips = [number, number];
const now = () => Math.floor(Date.now() / 1000);

/** Créées au premier besoin : rien à lancer à la mise en ligne. */
// Un booléen, pas une promesse : sur Workers, une promesse créée par une requête ne peut pas être attendue par une autre.
let ready = false;
function prepare(db: Database): Promise<unknown> {
    if (ready) return Promise.resolve();
    return db.batch([
        // « verified » : 0 trouvé par l'analyse, 1 décidé dans /admin, 2 confirmé par des visiteurs. « doubted » ne sert plus.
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
        // Correction montrée en ce moment aux visiteurs suivants : une seule par paire, la dernière envoyée.
        db.prepare('CREATE TABLE IF NOT EXISTS match_trials (pair TEXT PRIMARY KEY, id TEXT NOT NULL, voter TEXT NOT NULL, at INTEGER NOT NULL) WITHOUT ROWID'),
        // Qui trouve bonne la correction montrée ; une réponse à une correction d'avant ne compte plus.
        db.prepare(`CREATE TABLE IF NOT EXISTS match_agreed (pair TEXT NOT NULL, voter TEXT NOT NULL, trial TEXT NOT NULL, at INTEGER NOT NULL,
            PRIMARY KEY (pair, voter)) WITHOUT ROWID`),
        // Qui a ouvert quelle comparaison : une ligne par connexion, pour compter des personnes.
        db.prepare(`CREATE TABLE IF NOT EXISTS match_opens (pair TEXT NOT NULL, voter TEXT NOT NULL, left_id INTEGER NOT NULL, right_id INTEGER NOT NULL,
            at INTEGER NOT NULL, PRIMARY KEY (pair, voter)) WITHOUT ROWID`),
        // Personnes connectées qui ont signalé ce calage, et l'image où elles étaient, pour leur dire quand il est corrigé (« fixed_at »).
        db.prepare(`CREATE TABLE IF NOT EXISTS match_reports (pair TEXT NOT NULL, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, left_id INTEGER NOT NULL,
            right_id INTEGER NOT NULL, title TEXT NOT NULL, frame INTEGER, time REAL, at INTEGER NOT NULL, redone INTEGER NOT NULL DEFAULT 0, fixed_at INTEGER, seen INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (pair, user_id)) WITHOUT ROWID`),
        // Avant, ce que les visiteurs avaient confirmé était noté à part.
        db.prepare('CREATE TABLE IF NOT EXISTS match_checked (pair TEXT PRIMARY KEY, version INTEGER NOT NULL) WITHOUT ROWID'),
        db.prepare('UPDATE matches SET verified = 2 WHERE verified = 0 AND EXISTS (SELECT 1 FROM match_checked c WHERE c.pair = matches.pair AND c.version = matches.version)'),
        db.prepare('DELETE FROM match_checked'),
    ]).then(() => { ready = true; });
}

interface Stored { result: string; verified: number }
const stored = (db: Database, pair: string) =>
    db.prepare('SELECT result, verified FROM matches WHERE pair = ? AND (verified > 0 OR version = ?)').bind(pair, MATCH_VERSION).first<Stored>();

interface Trial { id: string; voter: string; result: string }
/** Correction montrée en ce moment, tant qu'elle n'a pas été vue par « most » personnes sans réponse. */
const trialOf = (db: Database, pair: string, most = 1e9) => db.prepare(`
    SELECT t.id, t.voter, f.result FROM match_trials t JOIN match_fixes f ON f.pair = t.pair AND f.voter = t.voter
    WHERE t.pair = ?1 AND (SELECT COUNT(*) FROM match_opens o WHERE o.pair = ?1 AND o.at >= t.at) < ?2`).bind(pair, most).first<Trial>();

const voterOf = (request: Request, env: AccountEnv, pair: string) => hmac(env.ACCOUNT_KEY ?? 'sakugaa', `match|${pair}|${rateLimitKey(request)}`);

export function parseClips(value: unknown): Clips | null {
    if (!Array.isArray(value) || value.length !== 2) return null;
    const [left, right] = value.map(Number) as Clips;
    return [left, right].every(id => Number.isInteger(id) && id > 0 && id < 1e9) ? [left, right] : null;
}

/** Le premier calage reste, sauf si la recherche a changé depuis. Confirmé par des visiteurs, il ne change qu'avec une autre confirmation ; décidé dans /admin, que là-bas. */
const store = (db: Database, pair: string, [left, right]: Clips, result: MatchRecord, verified: 0 | 1 | 2) => db.prepare(`
    INSERT INTO matches (pair, left_id, right_id, version, result, verified, doubted, at) VALUES (?, ?, ?, ?, ?, ?, 0, ?)
    ON CONFLICT (pair) DO UPDATE SET left_id = excluded.left_id, right_id = excluded.right_id, version = excluded.version, result = excluded.result,
        verified = excluded.verified, doubted = 0, at = excluded.at
        WHERE excluded.verified = 1 OR (excluded.verified = 2 AND matches.verified <> 1) OR (matches.verified = 0 AND matches.version <> excluded.version)`)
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

/** « trials » : la page sait demander si la correction d'un autre visiteur est bonne. « checked » : ce calage est confirmé. */
async function read(voter: string, pair: string, clips: Clips | null, db: Database, trials: boolean): Promise<Response> {
    const [row, trial] = await Promise.all([stored(db, pair), trials ? trialOf(db, pair, MAX_SHOWN) : null]);
    const result = row ? JSON.parse(row.result) as MatchRecord : await waitingResult(db, pair, voter);
    // Analyse d'avant, qui attendait encore une deuxième personne.
    if (!row && result && clips && isServable(result)) await keep(db, pair, clips, result);
    // Son auteur, lui, a gardé sa correction dans son navigateur.
    if (trial && trial.voter !== voter && row?.verified !== 1) {
        // Déjà trouvée bonne par cette connexion : elle la revoit, sans la question.
        const agreed = await db.prepare('SELECT 1 FROM match_agreed WHERE pair = ? AND voter = ? AND trial = ?').bind(pair, voter, trial.id).first();
        return json({ result: JSON.parse(trial.result), ...(agreed ? { checked: true } : { trial: trial.id, before: result }) });
    }
    return json({ result, ...(row?.verified && { checked: true }) });
}

/** Correction choisie dans /admin, pour la regarder avant de l'accepter. */
async function readFix(db: Database, pair: string, voter: string): Promise<Response> {
    const row = await db.prepare('SELECT result FROM match_fixes WHERE pair = ? AND voter = ?').bind(pair, voter).first<{ result: string }>();
    return json({ result: row && JSON.parse(row.result) });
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

/** Réponse d'un visiteur : ce calage est bon, ou non, et sa correction s'il en a fait une. */
async function answer(request: Request, body: Record<string, unknown>, pair: string, clips: Clips, env: AccountEnv, db: Database): Promise<Response> {
    const voter = await voterOf(request, env, pair);
    if (body.withdraw === true) {
        await db.batch(['match_trials', 'match_fixes'].map(table => db.prepare(`DELETE FROM ${table} WHERE pair = ? AND voter = ?`).bind(pair, voter)));
        return json({ ok: true });
    }
    const { good } = body;
    if (typeof good !== 'boolean') return fail(400, 'invalid');
    // Numéro de la correction qu'il avait sous les yeux.
    const trial = typeof body.trial === 'string' ? body.trial : null;
    if (good && trial) {
        const current = await trialOf(db, pair);
        const record = current?.id === trial && current.voter !== voter && parseRecord(JSON.parse(current.result));
        if (!record) return json({ ok: true });
        if (!await withinBudget(request, env, 'match', ANSWER_BYTES)) return fail(429, 'full');
        await db.prepare(`INSERT OR REPLACE INTO match_agreed (pair, voter, trial, at) SELECT ?1, ?2, ?3, ?4
            WHERE EXISTS (SELECT 1 FROM match_trials WHERE pair = ?1 AND id = ?3)`).bind(pair, voter, trial, now()).run();
        // Une ligne par connexion : la même personne ne compte pas deux fois.
        const agreed = await db.prepare('SELECT COUNT(*) AS people FROM match_agreed WHERE pair = ? AND trial = ?').bind(pair, trial).first<{ people: number }>();
        if ((agreed?.people ?? 0) >= ENOUGH_GOOD) await db.batch([store(db, pair, clips, record, 2), ...forget(db, pair), thank(db, pair)]);
        return json({ ok: true });
    }
    const fixes = good ? null : parseFixes(body.fixes);
    const corrected = fixes && parseRecord(body.result);
    const correction = fixes && corrected && isServable(corrected) ? [JSON.stringify(fixes), JSON.stringify(corrected)] as const : null;
    if (!await withinBudget(request, env, 'match', ANSWER_BYTES + (correction?.join('').length ?? 0))) return fail(429, 'full');
    const statements = [db.prepare('INSERT OR REPLACE INTO match_feedback (pair, voter, left_id, right_id, good, at) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(pair, voter, ...clips, good ? 1 : 0, now())];
    const wrong = good ? null : parseWrongFrame(body.wrong);
    if (wrong) {
        statements.push(db.prepare(`INSERT OR REPLACE INTO match_wrong (pair, voter, frame, drawing, time, at)
            SELECT ?1, ?2, ?3, ?4, ?5, ?6 WHERE (SELECT COUNT(*) FROM match_wrong WHERE pair = ?1 AND voter = ?2) < ?7`)
            .bind(pair, voter, wrong.frame, wrong.drawing, wrong.time, now(), MAX_WRONG));
    }
    if (trial) statements.push(db.prepare('DELETE FROM match_trials WHERE pair = ? AND id = ?').bind(pair, trial));
    if (correction) {
        statements.push(
            db.prepare('INSERT OR REPLACE INTO match_fixes (pair, voter, fixes, result, at) VALUES (?, ?, ?, ?, ?)').bind(pair, voter, ...correction, now()),
            db.prepare(`INSERT OR REPLACE INTO match_trials (pair, id, voter, at) SELECT ?1, ?2, ?3, ?4
                WHERE NOT EXISTS (SELECT 1 FROM matches WHERE pair = ?1 AND verified = 1)`).bind(pair, crypto.randomUUID(), voter, now()),
        );
    }
    if (good) {
        statements.push(db.prepare(`UPDATE matches SET verified = 2 WHERE pair = ?1 AND verified = 0 AND version = ?2
            AND (SELECT SUM(good) FROM match_feedback WHERE pair = ?1) >= ?3 AND (SELECT SUM(1 - good) FROM match_feedback WHERE pair = ?1) = 0`)
            .bind(pair, MATCH_VERSION, ENOUGH_GOOD));
    }
    // Sans compte, personne à prévenir ; l'administrateur, lui, sait ce qu'il corrige.
    const user = isReady(env) ? await currentUser(request, env) : null;
    if (user && !user.admin) {
        // L'image où il s'était arrêté, ou la première qu'il a corrigée lui-même.
        const spot = wrong ?? fixes?.[0];
        statements.push(good ? db.prepare('DELETE FROM match_reports WHERE pair = ? AND user_id = ? AND fixed_at IS NULL').bind(pair, user.id)
            : db.prepare('INSERT OR REPLACE INTO match_reports (pair, user_id, left_id, right_id, title, frame, time, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
                .bind(pair, user.id, ...clips, typeof body.title === 'string' ? body.title.trim().slice(0, MAX_TITLE) : '', spot?.frame ?? null, spot?.time ?? null, now()));
    }
    await db.batch(statements);
    return json({ ok: true });
}

/** Le calage signalé est corrigé : ceux qui l'avaient dit le verront sur leur compte. */
const thank = (db: Database, pair: string) => db.prepare('UPDATE match_reports SET fixed_at = ?1, at = ?1 WHERE pair = ?2 AND fixed_at IS NULL').bind(now(), pair);
/** Rien n'a été corrigé : il n'y a rien à annoncer. */
const unthank = (db: Database, pair: string) => db.prepare('DELETE FROM match_reports WHERE pair = ? AND fixed_at IS NULL').bind(pair);
/** « C'est bon », après une nouvelle analyse : celle-ci a corrigé ce qui était signalé. */
const thankIfRedone = (db: Database, pair: string) => [
    db.prepare('UPDATE match_reports SET fixed_at = ?1, at = ?1 WHERE pair = ?2 AND fixed_at IS NULL AND redone = 1').bind(now(), pair), unthank(db, pair),
];

export interface FixedReport { pair: string; clipId: number; otherId: number; title: string; /** Image signalée, comptée à partir de 1, et son moment. */ frame: number | null; time: number | null; createdAt: number; seen: boolean }
/** Calages signalés par cette personne, et corrigés depuis. */
export async function fixedReports(db: Database, userId: string): Promise<FixedReport[]> {
    await prepare(db);
    const { results } = await db.prepare(`SELECT pair, left_id AS clipId, right_id AS otherId, title, frame, time, fixed_at AS createdAt, seen FROM match_reports
        WHERE user_id = ? AND fixed_at IS NOT NULL ORDER BY fixed_at DESC LIMIT 30`).bind(userId).all<Omit<FixedReport, 'seen'> & { seen: number }>();
    return results.map(row => ({ ...row, seen: row.seen === 1 }));
}
export async function seeFixedReports(db: Database, userId: string): Promise<void> {
    await prepare(db);
    await db.prepare('UPDATE match_reports SET seen = 1 WHERE user_id = ? AND fixed_at IS NOT NULL AND seen = 0').bind(userId).run();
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
            const chosen = url.searchParams.get('fix');
            if (chosen) return await readFix(env.DB, pair, chosen);
            const voter = await voterOf(request, env, pair);
            const clips = parseClips(url.searchParams.get('clips')?.split('-'));
            const [response] = await Promise.all([
                read(voter, pair, clips, env.DB, url.searchParams.has('trials')),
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
        if (feedback) return await answer(request, body, body.pair, clips, env, env.DB);
        const result = parseRecord(body.result);
        return result ? await propose(request, body.pair, clips, result, env, env.DB) : fail(400, 'invalid');
    } catch (error) {
        console.error('Calages', error instanceof Error ? error.message : 'erreur inconnue');
        return fail(500, 'server');
    }
}

/**
 * « flagged » : quelqu'un a dit « No ». « trial » : corrigé par un visiteur, montré aux suivants. « checked » : confirmé par des
 * visiteurs ou dans /admin. « pending » : analysé, sans assez de réponses. « old » : utilisé, mais sans analyse à jour.
 */
export type MatchState = 'flagged' | 'trial' | 'pending' | 'checked' | 'old';
export interface MatchRow {
    pair: string;
    /** Null pour les analyses d'avant le 27 décembre 2026, tant que personne ne les a rouvertes : « findClips » les retrouve. */
    leftId: number | null;
    rightId: number | null;
    state: MatchState;
    /** 1 : décidé dans /admin. 2 : confirmé par des visiteurs. */
    verified: number;
    /** L'analyse n'a trouvé aucun calage. */
    empty: number;
    /** Un calage à jour est là : on peut le garder. */
    ready: number;
    people: number;
    good: number;
    bad: number;
    last: number;
    wrong: (WrongFrame & { votes: number })[];
    /** « shown » : montrée en ce moment aux visiteurs. */
    proposed: { voter: string; fixes: SentFix[]; shown: boolean }[];
}

const isEmpty = (result: string) => `(${result} LIKE '%"pieces":null%' OR ${result} LIKE '%"time":null%')`;

/** Pour /admin : toutes les comparaisons utilisées, même celles dont l'analyse n'est plus à jour. Celles qu'on critique d'abord, puis les plus ouvertes. */
export async function listMatches(db: Database): Promise<{ rows: MatchRow[] }> {
    await prepare(db);
    const [list, wrong, proposed] = await Promise.all([
        db.prepare(`
            WITH votes AS (SELECT pair, MAX(left_id) AS l, MAX(right_id) AS r, SUM(good) AS good, SUM(1 - good) AS bad, MAX(at) AS last FROM match_feedback GROUP BY pair),
                opened AS (SELECT pair, MAX(left_id) AS l, MAX(right_id) AS r, COUNT(*) AS people, MAX(at) AS last FROM match_opens GROUP BY pair),
                waiting AS (SELECT pair, MIN(${isEmpty('result')}) AS empty, MAX(at) AS last FROM match_proposals WHERE version = ?1 GROUP BY pair),
                past AS (SELECT pair, MAX(at) AS last FROM (SELECT pair, at FROM match_proposals UNION ALL SELECT pair, at FROM matches) GROUP BY pair),
                kept AS (SELECT * FROM matches WHERE verified > 0 OR version = ?1),
                pairs AS (SELECT pair FROM votes UNION SELECT pair FROM opened UNION SELECT pair FROM past)
            SELECT p.pair, COALESCE(m.left_id, v.l, o.l) AS leftId, COALESCE(m.right_id, v.r, o.r) AS rightId,
                CASE WHEN (SELECT COUNT(*) FROM match_opens s WHERE s.pair = t.pair AND s.at >= t.at) < ?2 AND t.pair IS NOT NULL THEN 'trial'
                    WHEN v.bad > 0 THEN 'flagged' WHEN k.verified > 0 THEN 'checked' WHEN k.pair IS NULL AND w.pair IS NULL THEN 'old' ELSE 'pending' END AS state,
                COALESCE(k.verified, 0) AS verified, COALESCE(${isEmpty('k.result')}, w.empty, 0) AS empty,
                k.pair IS NOT NULL OR COALESCE(w.empty, 1) = 0 AS ready,
                COALESCE(o.people, 0) AS people, COALESCE(v.good, 0) AS good, COALESCE(v.bad, 0) AS bad,
                MAX(COALESCE(o.last, 0), COALESCE(v.last, 0), COALESCE(h.last, 0)) AS last
            FROM pairs p LEFT JOIN votes v ON v.pair = p.pair LEFT JOIN opened o ON o.pair = p.pair LEFT JOIN waiting w ON w.pair = p.pair
                LEFT JOIN past h ON h.pair = p.pair LEFT JOIN matches m ON m.pair = p.pair
                LEFT JOIN kept k ON k.pair = p.pair LEFT JOIN match_trials t ON t.pair = p.pair
            ORDER BY bad DESC, people DESC, last DESC LIMIT ?3`).bind(MATCH_VERSION, MAX_SHOWN, MAX_LISTED).all<Omit<MatchRow, 'wrong' | 'proposed'>>(),
        db.prepare('SELECT pair, frame, MAX(drawing) AS drawing, MAX(time) AS time, COUNT(*) AS votes FROM match_wrong GROUP BY pair, frame ORDER BY frame LIMIT ?').bind(MAX_LISTED * MAX_WRONG)
            .all<WrongFrame & { pair: string; votes: number }>(),
        db.prepare(`SELECT f.pair, f.voter, f.fixes, t.voter IS NOT NULL AS shown FROM match_fixes f LEFT JOIN match_trials t ON t.pair = f.pair AND t.voter = f.voter
            ORDER BY f.at DESC LIMIT ?`).bind(MAX_LISTED).all<{ pair: string; voter: string; fixes: string; shown: number }>(),
    ]);
    return { rows: list.results.map(row => ({
        ...row,
        wrong: wrong.results.filter(({ pair }) => pair === row.pair),
        proposed: proposed.results.filter(({ pair }) => pair === row.pair).map(({ voter, fixes, shown }) => ({ voter, fixes: parseFixes(JSON.parse(fixes)) ?? [], shown: row.state === 'trial' && shown === 1 })),
    })) };
}

/** Les numéros des deux clips, d'après leurs fichiers. Null si Sakugabooru n'en a plus un. */
export async function findClips(pair: string): Promise<Clips | null> {
    return parseClips(await Promise.all(pair.split('-').map(async file => {
        const response = await cachedFetch(`https://www.sakugabooru.com/post.json?tags=md5:${file}`, 86_400, { headers: SOURCE_HEADERS });
        if (!response.ok) throw new Error(`Sakugabooru ${response.status}`);
        return (await response.json() as { id: number }[])[0]?.id;
    })));
}

/** Ce qui s'efface avec le temps. Les ouvertures, elles, restent quand un calage est décidé. */
const TEMPORARY = ['match_proposals', 'match_feedback', 'match_wrong', 'match_fixes', 'match_trials', 'match_agreed'];
const forget = (db: Database, pair: string) => TEMPORARY.map(table => db.prepare(`DELETE FROM ${table} WHERE pair = ?`).bind(pair));

/** Décision prise à la main : ces deux vidéos ne vont pas ensemble. */
export async function refuseMatch(db: Database, pair: string, clips: Clips): Promise<void> {
    await prepare(db);
    await db.batch([store(db, pair, clips, { pieces: null }, 1), ...forget(db, pair), unthank(db, pair)]);
}

/** Le calage gardé est oublié : la recherche repart de zéro chez les prochains visiteurs. */
export async function redoMatch(db: Database, pair: string): Promise<void> {
    await prepare(db);
    await db.batch([db.prepare('DELETE FROM matches WHERE pair = ?').bind(pair), ...forget(db, pair),
        db.prepare('UPDATE match_reports SET redone = 1 WHERE pair = ? AND fixed_at IS NULL').bind(pair)]);
}

/** Le calage affiché ici est bon : les avis sont effacés, et il n'est plus remis en cause. False s'il n'y en a aucun. */
export async function keepMatch(request: Request, env: AccountEnv, db: Database, pair: string, clips: Clips): Promise<boolean> {
    await prepare(db);
    const row = await stored(db, pair);
    const result = row ? JSON.parse(row.result) as MatchRecord : await waitingResult(db, pair, await voterOf(request, env, pair));
    if (!result) return false;
    await db.batch([store(db, pair, clips, result, 1), ...forget(db, pair), ...thankIfRedone(db, pair)]);
    return true;
}

/** La correction d'un visiteur devient le calage de tout le monde. */
export async function acceptFix(db: Database, pair: string, clips: Clips, voter: string): Promise<boolean> {
    await prepare(db);
    const row = await db.prepare('SELECT result FROM match_fixes WHERE pair = ? AND voter = ?').bind(pair, voter).first<{ result: string }>();
    const record = row && parseRecord(JSON.parse(row.result));
    if (!record) return false;
    await db.batch([store(db, pair, clips, record, 1), ...forget(db, pair), thank(db, pair)]);
    return true;
}

/** Efface les vieilles empreintes (toutes les 15 minutes, voir worker.ts). */
export async function cleanMatches(env: AccountEnv): Promise<void> {
    const db = env.DB;
    if (!db) return;
    await prepare(db);
    await db.batch([...TEMPORARY, 'match_opens', 'match_reports'].map(table => db.prepare(`DELETE FROM ${table} WHERE at < ?`).bind(now() - KEEP_SECONDS)));
}
