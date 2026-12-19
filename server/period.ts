/**
 * Périodes de /admin. « Aujourd'hui » et « Hier » vont de minuit à minuit, à l'heure de Paris : celle de l'admin.
 * Chaque période se compare à celle d'avant, de même durée : aujourd'hui à 15 h, c'est hier jusqu'à 15 h.
 */
export const PERIODS = ['today', 'yesterday', '7', '30'] as const;
/** « last24 » : les résumés gardés toutes les heures (voir saveSnapshot). */
export type PeriodId = typeof PERIODS[number] | 'last24';

/** En secondes ; « until » n'est pas compris. */
export interface Range { since: number; until: number }
export interface Period extends Range { hourly: boolean; before: Range; slots: string[] }

const HOUR = 3_600;
const DAY = 24 * HOUR;
const clock = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });

const sinceMidnight = (at: number) => {
    const [hours = 0, minutes = 0, seconds = 0] = clock.format(at * 1000).split(':').map(Number);
    return hours * HOUR + minutes * 60 + seconds;
};

/** Minuit à Paris, ce jour-là. */
export function midnight(at: number): number {
    const guess = at - sinceMidnight(at);
    // Les jours de changement d'heure, on tombe une heure à côté.
    const off = sinceMidnight(guess);
    return off === 0 ? guess : off > DAY / 2 ? guess + DAY - off : guess - off;
}

/** Nom d'une tranche, en temps universel : « 2026-12-18 » ou « 2026-12-18T09 ». */
export const slotOf = (value: unknown, hourly: boolean) => String(value).replace(' ', 'T').slice(0, hourly ? 13 : 10);

function slots({ since, until }: Range, hourly: boolean): string[] {
    const size = hourly ? HOUR : DAY;
    return Array.from({ length: Math.ceil((until - since) / size) }, (_, i) => slotOf(new Date((since + i * size) * 1000).toISOString(), hourly));
}

export function periodOf(id: PeriodId, now: number): Period {
    const today = midnight(now);
    if (id === 'today' || id === 'yesterday') {
        const since = id === 'today' ? today : midnight(today - 1);
        const until = id === 'today' ? now : today;
        const start = midnight(since - 1);
        // La journée en cours garde ses 24 colonnes : on voit ce qu'il en reste.
        return { since, until, hourly: true, before: { since: start, until: id === 'today' ? start + now - since : since }, slots: slots({ since, until: midnight(since + DAY + 2 * HOUR) }, true) };
    }
    const hourly = id === 'last24';
    const length = hourly ? DAY : Number(id) * DAY;
    const size = hourly ? HOUR : DAY;
    // On part d'une heure pile, ou d'un jour entier : la première colonne est complète.
    const since = (Math.floor(now / size) + 1) * size - length;
    return { since, until: now, hourly, before: { since: since - length, until: now - length }, slots: slots({ since, until: now }, hourly) };
}
