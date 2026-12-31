/**
 * Ce que les visiteurs regardent et cherchent, calculé à partir des pages vues :
 * scènes les plus vues, recherches, et ce qui monte par rapport à la période d'avant.
 * On classe par nombre de personnes : quelqu'un qui parcourt 25 pages d'un anime ne compte qu'une fois.
 */
export interface ViewRow { path: string; title: string; query: string; visitor: string; n: number }
export interface Watched { path: string; title: string; people: number; views: number }
export interface Searched { query: string; people: number; count: number }
/** « before » : personnes sur la période précédente, de même durée. */
export interface Rising { name: string; people: number; before: number }

function group(rows: ViewRow[], keyOf: (row: ViewRow) => string) {
    const groups = new Map<string, { people: Set<string>; views: number; titles: Map<string, number> }>();
    for (const row of rows) {
        const key = keyOf(row);
        if (!key) continue;
        const entry = groups.get(key) ?? { people: new Set<string>(), views: 0, titles: new Map<string, number>() };
        entry.people.add(row.visitor);
        entry.views += row.n;
        if (row.title) entry.titles.set(row.title, (entry.titles.get(row.title) ?? 0) + row.n);
        groups.set(key, entry);
    }
    return [...groups].sort(([, a], [, b]) => b.people.size - a.people.size || b.views - a.views);
}

/** Pages les plus vues ; « only » n'en garde que certaines, comme les clips. */
export const watched = (rows: ViewRow[], limit: number, only = ''): Watched[] =>
    group(rows, row => row.path.startsWith(only) ? row.path : '').slice(0, limit)
        .map(([path, { people, views, titles }]) => ({ path, title: [...titles].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '', people: people.size, views }));

export const searched = (rows: ViewRow[], limit: number): Searched[] =>
    group(rows, row => row.query).slice(0, limit).map(([query, { people, views }]) => ({ query, people: people.size, count: views }));

/** En dessous, une ville pourrait désigner quelqu'un : elle rejoint les autres. */
const MIN_PEOPLE = 3;
export interface CityRow { city: string; country: string; visitor: string; n: number }

export function cityList(rows: CityRow[], limit: number): { city: string; country: string; count: number }[] {
    const cities = new Map<string, { city: string; country: string; count: number; people: Set<string> }>();
    for (const { city, country, visitor, n } of rows) {
        const key = `${city}|${country}`;
        const entry = cities.get(key) ?? { city, country, count: 0, people: new Set<string>() };
        entry.count += n;
        entry.people.add(visitor);
        cities.set(key, entry);
    }
    const all = [...cities.values()].sort((a, b) => b.count - a.count);
    const shown = all.filter(row => row.people.size >= MIN_PEOPLE).slice(0, limit).map(({ city, country, count }) => ({ city, country, count }));
    const others = all.reduce((sum, row) => sum + row.count, 0) - shown.reduce((sum, row) => sum + row.count, 0);
    return others ? [...shown, { city: 'Autres villes', country: '', count: others }] : shown;
}

/** Anime, animateur, studio ou technique d'une page : la recherche, ou la page elle-même (« /anime/black-clover »). */
function subject({ path, query }: ViewRow): string {
    const page = /^\/(?:anime|artists|studios)\/([^/]+)$/.exec(path)?.[1];
    if (!page) return query.replace(/_series$/, '');
    let name = page;
    try { name = decodeURIComponent(page); } catch { /* gardé tel quel */ }
    return name.replace(/-/g, '_').replace(/_series$/, '');
}

/** Ce qui attire plus de monde qu'avant ; null si la période d'avant n'a aucune donnée. */
export function rising(now: ViewRow[], before: ViewRow[], limit: number): Rising[] | null {
    if (!before.length) return null;
    const past = new Map(group(before, subject).map(([name, { people }]) => [name, people.size]));
    return group(now, subject)
        .map(([name, { people }]) => ({ name, people: people.size, before: past.get(name) ?? 0 }))
        .filter(row => row.people >= 2 && row.people > row.before)
        .sort((a, b) => (b.people - b.before) - (a.people - a.before) || b.people - a.people)
        .slice(0, limit);
}

/** Clips défilés jusqu'à quitter For you : « under » est la limite, non comprise ; null au-delà. */
const DEPTHS = [2, 5, 20, null] as const;
/** À partir de là, on a vraiment fait défiler. */
const SCROLLED = 3;
/** Au-delà, ce n'est plus une personne. */
const MAX_SHOWN = 2_000;

export interface FeedStats {
    people: number;
    scrolled: number;
    /** Clips défilés, en tout, et par la personne du milieu. */
    clips: number;
    median: number;
    depths: { under: number | null; people: number }[];
    /** Personnes qui l'ont fait, et nombre de fois. */
    actions: Record<string, { people: number; times: number }>;
}

/** For you : une ligne par visiteur et par signal, « seen:12 » ou « like ». L'empreinte change chaque jour : une personne compte une fois par jour. */
export function feedStats(rows: { what: string; visitor: string; n: number }[]): FeedStats {
    const shown = new Map<string, number>();
    const actions = new Map<string, { people: Set<string>; times: number }>();
    for (const { what, visitor, n } of rows) {
        const seen = /^seen:(\d{1,4})$/.exec(what);
        // Quelqu'un qui aime un clip sans que son départ ait été reçu en a vu au moins un.
        shown.set(visitor, Math.min(MAX_SHOWN, (shown.get(visitor) ?? 0) + (seen ? Number(seen[1]) * n : 0)));
        if (seen) continue;
        const action = actions.get(what) ?? { people: new Set<string>(), times: 0 };
        action.people.add(visitor);
        action.times += n;
        actions.set(what, action);
    }
    const counts = [...shown.values()].map(count => Math.max(1, count)).sort((a, b) => a - b);
    return {
        people: counts.length,
        scrolled: counts.filter(count => count >= SCROLLED).length,
        clips: counts.reduce((total, count) => total + count, 0),
        median: counts[Math.floor(counts.length / 2)] ?? 0,
        depths: DEPTHS.map((under, i) => ({ under, people: counts.filter(count => count >= (DEPTHS[i - 1] ?? 0) && count < (under ?? Infinity)).length })),
        actions: Object.fromEntries([...actions].map(([name, { people, times }]) => [name, { people: people.size, times }])),
    };
}
