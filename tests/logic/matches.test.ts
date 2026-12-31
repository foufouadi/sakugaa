/** Les calages gardés et leur correction par les visiteurs. */
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { parseFixes, parseRecord, sameRecord, type MatchRecord } from '../../lib/match-record';
import { cleanBudgets } from '../../server/day-budget';
import type { AccountEnv } from '../../server/env';
import { sha256 } from '../../server/crypto';
import { acceptFix, cleanMatches, fixedReports, keepMatch, listMatches, matchResponse, redoMatch, seeFixedReports } from '../../server/matches';
import { file, memoryDatabase, same } from './tools';

const [ANNA, BOB, CLEO, DAVE] = ['203.0.113.1', '203.0.113.2', '203.0.113.3', '203.0.113.4'];
const at = (offset: number): MatchRecord => ({ pieces: [{ from: 0, to: 60, offset }], fps: [24, 24] });
interface Answer { result: { pieces: { offset: number }[] } | null; trial?: string; checked?: boolean }

// Une seule base, comme sur le site : ses tables ne sont créées qu'une fois. Chaque essai a sa propre paire de clips.
const { sqlite, db, value } = memoryDatabase();
sqlite.exec(readFileSync(new URL('../../migrations/0001_accounts.sql', import.meta.url), 'utf8'));
let pairs = 0;
function site() {
    const env = { DB: db, ACCOUNT_KEY: 'k'.repeat(40), ACCOUNT_LIMIT: { limit: async () => ({ success: true }) } } as unknown as AccountEnv;
    const call = async (path: string, ip: string, body?: unknown, origin = 'https://sakugaa.com') => {
        const url = new URL(path, 'https://sakugaa.com');
        const request = new Request(url, { headers: { 'cf-connecting-ip': ip, ...(body !== undefined && { origin, 'content-type': 'application/json' }) }, ...(body !== undefined && { method: 'POST', body: JSON.stringify(body) }) });
        const response = (await matchResponse(request, url, env))!;
        return { status: response.status, body: await response.json() as Answer };
    };
    const pair = `${file(++pairs)}-${file(1_000 + pairs)}`;
    return {
        env, call, pair,
        see: async (ip: string) => (await call(`/api/match?pair=${pair}&clips=1-2&trials=1`, ip)).body,
        send: (ip: string, result: unknown, more: object = {}) => call('/api/match', ip, { pair, clips: [1, 2], result, ...more }),
        rate: (ip: string, answer: object) => call('/api/match/feedback', ip, { pair, clips: [1, 2], ...answer }),
        fix: (ip: string, offset: number) => call('/api/match/feedback', ip, { pair, clips: [1, 2], good: false, fixes: [{ time: 1, frame: 24, drawing: 30, other: 1.2 }], result: at(offset) }),
        verified: () => value(`SELECT verified FROM matches WHERE pair = '${pair}'`),
    };
}

describe('Calages gardés', () => {
    it('le premier calage sert à tous les suivants', async () => {
        const { see, send } = site();
        same((await see(ANNA)).result, null, 'paire jamais vue');
        same((await send(ANNA, at(1.5))).status, 200);
        same((await see(BOB)).result?.pieces[0]?.offset, 1.5);
    });
    it('un « No » est visible dans /admin', async () => {
        const { pair, send, rate, see } = site();
        await send(ANNA, at(1.5));
        await see(BOB);
        await rate(BOB, { good: false, wrong: { time: 1, frame: 24, drawing: 24 } });
        same((await listMatches(db)).rows.filter(row => row.pair === pair).map(row => [row.state, row.good, row.bad, row.wrong.length]), [['flagged', 0, 1, 1]]);
    });
    it('un envoi venu d\'un autre site ou mal formé est refusé', async () => {
        const { call, pair, send, see } = site();
        const body = { pair, clips: [1, 2], result: at(1) };
        same((await call('/api/match', ANNA, body, 'https://example.com')).status >= 400, true, 'autre site');
        for (const wrong of [{ pieces: [] }, { pieces: [{ from: 5, to: 1, offset: 0 }] }, { pieces: 'x' }, null, 3]) same((await send(ANNA, wrong)).status >= 400, true, JSON.stringify(wrong));
        same((await see(BOB)).result, null, 'rien n\'est gardé');
        same(value(`SELECT COUNT(*) FROM matches WHERE pair = '${pair}'`), 0);
    });
    it('le ménage de chaque jour garde les calages', async () => {
        const { env, send, see } = site();
        await send(ANNA, at(1.5));
        sqlite.exec("UPDATE day_budget SET day = '2020-01-01'");
        await cleanBudgets(env);
        await cleanMatches(env);
        same((await see(BOB)).result?.pieces[0]?.offset, 1.5);
    });
});

describe('Merci à qui a signalé', () => {
    const signedIn = async (id: string) => {
        sqlite.prepare('INSERT OR IGNORE INTO users (id, google_key, name, created_at) VALUES (?, ?, ?, 0)').run(id, id, id);
        sqlite.prepare('INSERT OR REPLACE INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, 0, 4000000000)').run(await sha256(`jeton-${id}`), id);
        return { cookie: `__Host-session=jeton-${id}` };
    };
    const saidNo = async (pair: string, env: AccountEnv, headers: Record<string, string>, ip: string, more: object = { good: false }) => {
        const url = new URL('https://sakugaa.com/api/match/feedback');
        const request = new Request(url, { method: 'POST', headers: { ...headers, 'cf-connecting-ip': ip, origin: url.origin, 'content-type': 'application/json' }, body: JSON.stringify({ pair, clips: [1, 2], ...more }) });
        same((await matchResponse(request, url, env))!.status, 200);
    };
    const open = () => {
        const { env, ...rest } = site();
        return { ...rest, env: { ...env, GOOGLE_CLIENT_ID: 'g', GOOGLE_CLIENT_SECRET: 'g', ADMIN_ID: 'chef' } as unknown as AccountEnv };
    };
    it('avec un compte, prévenu une fois la correction acceptée, pas avant', async () => {
        const { env, pair, send, fix } = open();
        await send(ANNA, at(1.5));
        await saidNo(pair, env, await signedIn('lea'), BOB, { good: false, title: 'Evangelion', wrong: { time: 2.7, frame: 65, drawing: 8 } });
        await saidNo(pair, env, await signedIn('chef'), DAVE);
        await saidNo(pair, env, {}, CLEO);
        same(await fixedReports(db, 'lea'), [], 'pas encore corrigé');
        await fix(CLEO, 2);
        same(await acceptFix(db, pair, [1, 2], String(value(`SELECT voter FROM match_fixes WHERE pair = '${pair}'`))), true);
        same((await fixedReports(db, 'lea')).map(({ clipId, otherId, title, frame, time, seen }) => [clipId, otherId, title, frame, time, seen]), [[1, 2, 'Evangelion', 65, 2.7, false]]);
        same(value(`SELECT COUNT(*) FROM match_reports WHERE pair = '${pair}'`), 1, 'ni l\'administrateur, ni les visiteurs sans compte');
        await seeFixedReports(db, 'lea');
        same((await fixedReports(db, 'lea'))[0]?.seen, true);
        sqlite.exec("DELETE FROM users WHERE id = 'lea'");
        same(value(`SELECT COUNT(*) FROM match_reports WHERE pair = '${pair}'`), 0, 'le compte supprimé emporte tout');
    });
    it('rien à annoncer si le calage était bon', async () => {
        const { env, pair, send } = open();
        await send(ANNA, at(1.5));
        await saidNo(pair, env, await signedIn('max'), BOB);
        same(await keepMatch(new Request('https://sakugaa.com/'), env, db, pair, [1, 2]), true);
        same(await fixedReports(db, 'max'), []);
    });
    it('prévenu aussi quand une nouvelle analyse a tout corrigé', async () => {
        const { env, pair, send } = open();
        await send(ANNA, at(1.5));
        await saidNo(pair, env, await signedIn('zoe'), BOB);
        await redoMatch(db, pair);
        await send(CLEO, at(2));
        await keepMatch(new Request('https://sakugaa.com/'), env, db, pair, [1, 2]);
        same((await fixedReports(db, 'zoe')).map(({ frame }) => frame), [null]);
    });
});

describe('Corrections des visiteurs', () => {
    it('proposée au suivant, gardée quand deux autres personnes disent « Yes »', async () => {
        const { send, fix, see, rate, verified } = site();
        await send(ANNA, at(1.5));
        await fix(ANNA, 2);
        const { trial, result } = await see(BOB);
        same([typeof trial, result?.pieces[0]?.offset], ['string', 2], 'montrée au suivant');
        same((await see(ANNA)).trial, undefined, 'pas de question à son auteur');
        await rate(ANNA, { good: true, trial });
        for (let i = 0; i < 3; i++) await rate(BOB, { good: true, trial });
        same(verified(), 0, 'la même personne plusieurs fois ne suffit pas');
        await rate(CLEO, { good: true, trial });
        const after = await see(DAVE);
        same([after.result?.pieces[0]?.offset, after.trial, after.checked], [2, undefined, true], 'gardée pour de bon');
    });
    it('un « No » remet le calage d\'avant', async () => {
        const { send, fix, see, rate } = site();
        await send(ANNA, at(1.5));
        await fix(ANNA, 2);
        await rate(BOB, { good: false, trial: (await see(BOB)).trial });
        const after = await see(CLEO);
        same([after.result?.pieces[0]?.offset, after.trial], [1.5, undefined]);
    });
    it('retirée par son auteur, elle ne peut plus être gardée', async () => {
        const { send, fix, see, rate, verified } = site();
        await send(ANNA, at(1.5));
        await fix(ANNA, 2);
        const { trial } = await see(BOB);
        await rate(BOB, { good: true, trial });
        await rate(ANNA, { withdraw: true });
        await rate(CLEO, { good: true, trial });
        same([verified(), (await see(DAVE)).result?.pieces[0]?.offset], [0, 1.5]);
    });
    it('une correction plus récente repart de zéro', async () => {
        const { send, fix, see, rate, verified } = site();
        await send(ANNA, at(1.5));
        await fix(ANNA, 2);
        const old = (await see(BOB)).trial;
        await rate(BOB, { good: true, trial: old });
        await fix(DAVE, 3);
        await rate(CLEO, { good: true, trial: old });
        await rate(CLEO, { good: true, trial: (await see(CLEO)).trial });
        same(verified(), 0);
        same((await see(BOB)).result?.pieces[0]?.offset, 3);
    });
});

describe('Forme des calages', () => {
    it('deux analyses presque pareilles disent la même chose', () => {
        same(sameRecord(at(1.5), at(1.5 + 1 / 48)), true, 'une demi-image d\'écart');
        same(sameRecord(at(1.5), at(1.75)), false, 'six images d\'écart');
        same(sameRecord({ pieces: null }, at(1)), false);
    });
    it('un calage relu est identique', () => {
        const record = { pieces: [{ from: 0, to: 2, offset: 0.5 }, { from: 2, to: 4, offset: 1, rate: 0.5, earliest: 2.5, latest: 3.9 }], fps: [24, 24] };
        same(parseRecord(JSON.parse(JSON.stringify(record))), record);
    });
    it('les corrections hors limites sont refusées', () => {
        same(parseFixes([]), null);
        same(parseFixes([{ time: -1, frame: 1, drawing: 1, other: 0 }]), null);
        same(parseFixes([{ time: 1, frame: 24, drawing: 30, other: 1.2 }])?.length, 1);
    });
});
