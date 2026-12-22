/** Rapport jour par jour de /admin : les chiffres de chaque journée, à l'heure de Paris. */
import type { Day } from '@/lib/day-report';
import { DEFAULT_LIMIT } from '@/lib/frame-budget';
import { COMPLETE_SINCE, sql, type AnalyticsEnv } from './analytics';
import { midnight } from './period';
import { collectVisits, prepareTables } from './visits';

const DAYS = 7;

export interface DailyReport { days: Day[]; frameLimit: number; problems: string[] }

export async function dailyReport(env: AnalyticsEnv): Promise<DailyReport> {
    const db = env.DB!;
    const problems: string[] = [];
    const safe = <T>(label: string, task: Promise<T>, fallback: T) => task.catch((error: unknown) => {
        problems.push(`${label}: ${error instanceof Error ? error.message : 'erreur'}`);
        return fallback;
    });
    await prepareTables(db);
    const now = Math.floor(Date.now() / 1000);
    // De la plus récente à la plus ancienne, sans les jours comptés à moitié.
    const starts = [midnight(now)];
    while (starts.length < DAYS) {
        const before = midnight(starts.at(-1)! - 1);
        if (before < COMPLETE_SINCE) break;
        starts.push(before);
    }
    const first = starts.at(-1)!;
    const dayOf = (at: number) => starts.find(start => at >= start);
    const configured = Boolean(env.CF_ANALYTICS_TOKEN && env.CF_ACCOUNT_ID);

    const [requests, users, budget, deploys] = await Promise.all([
        configured ? safe('requêtes', sql(env, `SELECT toStartOfInterval(timestamp, INTERVAL '1' HOUR) AS slot, blob5 AS bot, double1 >= 500 AS failed, SUM(_sample_interval) AS n FROM sakugaa WHERE index1 = 'req' AND timestamp >= toDateTime(${first}) GROUP BY slot, bot, failed`), []) : Promise.resolve([]),
        safe('comptes', db.prepare('SELECT created_at AS at FROM users WHERE created_at >= ?').bind(first).all<{ at: number }>().then(r => r.results), []),
        // La table n'existe qu'après la première extraction.
        db.prepare('SELECT day, used FROM frame_budget ORDER BY day DESC LIMIT ?').bind(DAYS + 1).all<{ day: string; used: number }>().then(r => r.results, () => []),
        safe('mises en ligne', db.prepare("SELECT DISTINCT json_extract(quarter, '$.deployedAt') AS at FROM snapshots WHERE at >= ?").bind(first).all<{ at: string | null }>().then(r => r.results), []),
    ]);

    const days: Day[] = [];
    // Un jour après l'autre : les visites d'une journée font des milliers de lignes.
    for (const [index, since] of starts.entries()) {
        const until = index ? starts[index - 1]! : now;
        const visits = await safe('visites', collectVisits(db, { since, until }), null);
        if (!visits) continue;
        let humans = 0, bots = 0, errors = 0;
        for (const row of requests) {
            if (row.bot === 'internal' || dayOf(Date.parse(`${String(row.slot).replace(' ', 'T')}Z`) / 1000) !== since) continue;
            const count = Number(row.n) || 0;
            if (row.bot) bots += count;
            else {
                humans += count;
                if (Number(row.failed) === 1) errors += count;
            }
        }
        const action = (kind: string) => visits.actions.find(row => row.kind === kind)?.visits ?? 0;
        // Midi à Paris tombe le même jour en temps universel.
        const date = new Date((since + 43_200) * 1000).toISOString().slice(0, 10);
        days.push({
            since, partial: index === 0,
            visits: visits.total, hooked: visits.interested, left: visits.left,
            downloads: action('download'), compares: action('compare'), favorites: action('favorite'),
            searches: visits.searches.total, empty: visits.empty.visits,
            accounts: users.filter(user => dayOf(user.at) === since).length,
            frames: budget.find(row => row.day === date)?.used ?? null,
            robots: humans + bots ? bots / (humans + bots) : null,
            errors,
            deploys: deploys.flatMap(row => row.at && dayOf(Date.parse(row.at) / 1000) === since ? [row.at] : []).sort(),
            places: visits.places.map(({ place, views }) => ({ place, views })),
        });
    }
    return { days, frameLimit: Number(env.FRAME_DAILY_LIMIT ?? DEFAULT_LIMIT), problems };
}
