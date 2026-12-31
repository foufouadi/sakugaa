/**
 * Statistiques du site, gardées dans Analytics Engine (jeu de données « sakugaa »).
 * Rien n'identifie une personne : ni cookie, ni adresse IP. Le « visiteur » est une
 * empreinte qui change chaque jour, pour compter les visiteurs uniques d'une journée.
 *
 * Une ligne = un point, toujours rangé de la même façon :
 *   index1  « req » (requête vue par le Worker), « view » (page vue dans un navigateur) ou « event »
 *   blob1   genre de requête (page, nav, frame, api…), « view », ou nom de l'événement
 *   blob2   chemin
 *   blob3   détail : recherche tapée, note d'erreur
 *   blob4   pays
 *   blob5   robot (vide pour un humain, « internal » quand le site s'appelle lui-même)
 *   blob6   empreinte du visiteur (pages vues et événements)
 *   blob7   site d'où vient le visiteur, « direct » si inconnu ; vide après l'arrivée
 *   blob8   titre de la page
 *   blob9   ville (pages vues)
 *   blob10  appareil : mobile, tablet ou desktop (pages vues)
 *   blob11  navigateur, blob12 système, blob13 langue (pages vues)
 *   double1 code de réponse (requêtes)
 *   double2 miniatures extraites pour cette requête
 * Pour une requête (« req »), les blobs 6 à 9 disent plutôt qui appelle, pour reconnaître un robot caché :
 *   blob6   version HTTP, blob7 réseau (opérateur ou hébergeur), blob8 navigateur annoncé, blob9 version du site
 *
 * Les visites sont à part, dans la base (voir visits.ts).
 */
import { collectionTotals } from './collections';
import { likeStats, type LikeStats } from './likes';
import { cityList, feedStats, type FeedStats, rising, searched, watched, type Rising, type Searched, type ViewRow, type Watched } from './audience';
import { DEFAULT_LIMIT } from '../lib/frame-budget';
import { rateLimitKey } from '../lib/rate-limit';
import { withinBudget } from './day-budget';
import { allowed, isReady, siteOrigin, type AccountEnv } from './env';
import { readText } from './http';
import { periodOf, slotOf, type PeriodId, type Range } from './period';
import { currentUser } from './session';
import { collectVisits, countActive, KEEP_DAYS, prepareTables, recordStep, type VisitStats } from './visits';

export interface AnalyticsDataset {
    writeDataPoint(point: { indexes?: string[]; blobs?: string[]; doubles?: number[] }): void;
}

export interface AnalyticsEnv extends AccountEnv {
    ANALYTICS?: AnalyticsDataset;
    FRAME_DAILY_LIMIT?: string;
    /** Jeton Cloudflare en lecture seule (« Account Analytics: Read »), pour relire les statistiques. */
    CF_ANALYTICS_TOKEN?: string;
    CF_ACCOUNT_ID?: string;
    /** Version en ligne, et date de sa mise en ligne. */
    VERSION?: { id: string; timestamp?: string };
}

interface CfProperties { country?: string; city?: string; verifiedBotCategory?: string; httpProtocol?: string; asn?: number; asOrganization?: string }

/** Robots qui se présentent comme tels, et outils qui ne sont pas des navigateurs. */
const BOT_AGENT = /(bot|crawl|spider|slurp|scrape|fetch|preview|monitor|curl|wget|python|go-http|java\/|okhttp|axios|node-fetch|headless|lighthouse|facebookexternalhit|whatsapp|telegram|discord|embedly|vercel|uptime)/i;
/** Robots dont le nom ne contient pas « bot » : sans cette liste, Meta s'appelait « crawler ». */
const KNOWN_BOT = /(meta-[a-z]+|facebookexternalhit|(?:chatgpt|perplexity|claude|mistralai)-user|google-[a-z-]+|bytespider|whatsapp|telegram)/i;
const NAMED_BOT = /([a-z0-9_.-]*(?:bot|crawler|spider)[a-z0-9_.-]*)/i;
const DATASET = 'sakugaa';
const cut = (text: string, length: number) => text.slice(0, length);

const INTERNAL = 'internal';
/** Moteurs de recherche reconnus par Cloudflare (Google, Bing…) : bienvenus, et ils se limitent eux-mêmes. */
const SEARCH_ENGINE = 'Search Engine Crawler';

/** Appel du site à lui-même (miniatures, pages rafraîchies) : Cloudflare ajoute toujours une adresse aux visites venues de l'extérieur. */
export const isInternal = (request: Request) => !request.headers.has('cf-connecting-ip');

/** Les visites de l'admin ne comptent pas. Sans cookie de session, aucune lecture de la base. */
const isAdmin = async (request: Request, env: AnalyticsEnv) =>
    isReady(env) && Boolean((await currentUser(request, env).catch(() => null))?.admin);

/** Vide pour un humain ; sinon, de quel robot il s'agit. */
export function botLabel(request: Request): string {
    if (isInternal(request)) return INTERNAL;
    const cf = (request as Request & { cf?: CfProperties }).cf;
    const agent = request.headers.get('user-agent') ?? '';
    if (!agent) return 'no user-agent';
    const named = (agent.match(KNOWN_BOT) ?? agent.match(NAMED_BOT))?.[1];
    if (cf?.verifiedBotCategory) return cut(`${named ?? 'verified'} (${cf.verifiedBotCategory})`, 80);
    if (BOT_AGENT.test(agent)) return cut(named ?? agent.match(BOT_AGENT)?.[1]?.toLowerCase() ?? 'tool', 80);
    return '';
}

/** Google, Bing… Vérifié par Cloudflare, pas d'après le nom que le programme se donne. */
export const isSearchEngine = (request: Request) => (request as Request & { cf?: CfProperties }).cf?.verifiedBotCategory === SEARCH_ENGINE;

/** Aperçu d'un lien partagé (Discord, X…) : demandé par un robot, mais vu par des gens. */
const LINK_PREVIEW = /discord|twitter|facebookexternalhit|whatsapp|telegram|slack|linkedin|embedly|preview/i;
/** Robots de Meta qui parcourent le site pour son moteur : Cloudflare les range avec les aperçus de liens. */
const NOT_PREVIEW = /meta-webindexer|meta-externalagent/i;
/** Le même, vérifié par Cloudflare comme les moteurs de recherche. */
export const isVerifiedPreview = (request: Request) => (request as Request & { cf?: CfProperties }).cf?.verifiedBotCategory === 'Page Preview' && !NOT_PREVIEW.test(request.headers.get('user-agent') ?? '');
/** Robot d'IA, de statistiques… vérifié par Cloudflare, ou qui dit être celui de Meta : ni un moteur de recherche, ni un aperçu de lien. */
export const isKnownRobot = (request: Request) => !isSearchEngine(request) && !isVerifiedPreview(request)
    && (Boolean((request as Request & { cf?: CfProperties }).cf?.verifiedBotCategory) || NOT_PREVIEW.test(request.headers.get('user-agent') ?? ''));

/** Robot pour qui on ne fabrique pas d'image. Le site lui-même en demande pour ses visiteurs. */
export function isPlainRobot(request: Request): boolean {
    const label = botLabel(request);
    const agent = `${label} ${request.headers.get('user-agent') ?? ''}`;
    return label !== '' && label !== INTERNAL && (NOT_PREVIEW.test(agent) || !LINK_PREVIEW.test(agent));
}

const country = (request: Request) => (request as Request & { cf?: CfProperties }).cf?.country ?? '';
const city = (request: Request) => cut((request as Request & { cf?: CfProperties }).cf?.city ?? '', 80);

/** D'après le navigateur annoncé. Un iPad récent se présente comme un Mac : il compte comme ordinateur. */
function deviceOf(request: Request): string {
    const agent = request.headers.get('user-agent') ?? '';
    if (/ipad|tablet|android(?!.*mobile)/i.test(agent)) return 'tablet';
    return /mobi|iphone|ipod/i.test(agent) ? 'mobile' : 'desktop';
}

/** Seulement le nom : la version exacte n'apprend rien, et distinguerait trop les gens. */
function browserOf(request: Request): string {
    const agent = request.headers.get('user-agent') ?? '';
    const names: [RegExp, string][] = [[/edg(a|ios)?\//i, 'Edge'], [/opr\/|opera/i, 'Opera'], [/samsungbrowser/i, 'Samsung Internet'], [/firefox|fxios/i, 'Firefox'], [/chrome|crios/i, 'Chrome'], [/safari/i, 'Safari']];
    return names.find(([pattern]) => pattern.test(agent))?.[1] ?? 'Autre';
}

function systemOf(request: Request): string {
    const agent = request.headers.get('user-agent') ?? '';
    const names: [RegExp, string][] = [[/iphone|ipad|ipod/i, 'iOS'], [/android/i, 'Android'], [/windows/i, 'Windows'], [/mac os/i, 'macOS'], [/cros/i, 'ChromeOS'], [/linux/i, 'Linux']];
    return names.find(([pattern]) => pattern.test(agent))?.[1] ?? 'Autre';
}

/** « fr-FR,fr;q=0.9 » → « fr ». */
const languageOf = (request: Request) => /^[a-z]{2,3}(?=[-,;]|$)/i.exec(request.headers.get('accept-language') ?? '')?.[0].toLowerCase() ?? '';

/**
 * D'où vient le visiteur : seulement le nom du site. « utm_source » passe en premier quand c'est un nom de site :
 * ChatGPT l'ajoute à ses liens, alors que le navigateur ne transmet pas toujours le site précédent.
 * Les autres étiquettes de campagne sont ignorées.
 */
function sourceOf(address: URL, ref: unknown): string {
    const tagged = address.searchParams.get('utm_source')?.trim().toLowerCase().replace(/^www\./, '');
    if (tagged && /^[a-z0-9-]{1,60}(\.[a-z0-9-]{1,30})+$/.test(tagged)) return tagged;
    if (typeof ref !== 'string' || !ref) return 'direct';
    try {
        const host = new URL(ref).hostname.replace(/^www\./, '');
        return host === 'sakugaa.com' ? '' : cut(host, 100);
    } catch {
        return '';
    }
}

export type RequestKind = 'page' | 'nav' | 'frame' | 'api' | 'next' | 'other';

export function requestKind(request: Request, url: URL): RequestKind {
    if (url.pathname.startsWith('/api/frame/')) return 'frame';
    if (url.pathname.startsWith('/api/')) return 'api';
    if (url.pathname.startsWith('/_next/')) return 'next';
    if (url.searchParams.has('_rsc') || request.headers.has('rsc')) return 'nav';
    if (url.pathname.includes('.')) return 'other';
    return 'page';
}

/** Une requête vue par le Worker. Les miniatures sont regroupées, sauf en cas d'incident : on garde alors laquelle. */
export async function logRequest(env: AnalyticsEnv, request: Request, url: URL, status: number, note = '', made = 0): Promise<void> {
    // Une erreur reste une erreur, même vue par l'admin.
    if (status < 500 && !note && !made && await isAdmin(request, env)) return;
    const kind = requestKind(request, url);
    const path = kind === 'frame' && !note ? '/api/frame/*' : cut(url.pathname, 200);
    const cf = (request as Request & { cf?: CfProperties }).cf;
    env.ANALYTICS?.writeDataPoint({
        indexes: ['req'],
        blobs: [kind, path, cut(note, 200), country(request), botLabel(request),
            cf?.httpProtocol ?? '', cut(cf?.asOrganization ?? '', 80), cut(request.headers.get('user-agent') ?? '', 150), cut(env.VERSION?.id ?? '', 8)],
        doubles: [status, made],
    });
}

/** Empreinte du jour : la même personne donne la même empreinte jusqu'à minuit, puis une autre. */
async function visitor(env: AnalyticsEnv, request: Request): Promise<string> {
    const day = new Date().toISOString().slice(0, 10);
    const ip = request.headers.get('cf-connecting-ip') ?? '';
    const agent = request.headers.get('user-agent') ?? '';
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.ACCOUNT_KEY ?? 'sakugaa'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${day}|${ip}|${agent}`));
    return [...new Uint8Array(mac, 0, 8)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

const EVENTS = new Set(['compare', 'empty', 'favorite', 'share', 'download', 'error', 'search', 'comparable', 'showcase', 'showcase-seen', 'feed']);
/** Comptés, mais pas montrés dans le déroulé des visites. */
const QUIET = new Set(['comparable', 'showcase', 'showcase-seen', 'feed']);
/** Au-delà, la page est sans doute restée ouverte sans personne devant. */
const MAX_SECONDS = 1_800;
const SEARCH_PARAMS = ['search', 'tags'];

/** Recherche contenue dans l'adresse d'une page : « /animations?search=fire » → « fire ». */
function searchOf(address: URL): string {
    for (const name of SEARCH_PARAMS) {
        const value = address.searchParams.get(name);
        if (value) return cut(value.trim().replace(/\s+/g, ' '), 200);
    }
    return '';
}

/**
 * Hébergeurs qui louent des connexions aux programmes. Depuis le 20 décembre 2026, un robot y lance de vrais navigateurs,
 * une page de 2 secondes chacun : rien d'autre ne le distingue d'un visiteur. Les rares personnes
 * qui passent par un VPN chez eux ne sont pas comptées non plus.
 */
const RENTED = new Set([212238, 9009, 62874, 30058, 64249, 46635, 27411, 18779, 55470, 396356, 201341, 47007, 3257, 263740]);
const isRented = (request: Request) => RENTED.has((request as Request & { cf?: CfProperties }).cf?.asn ?? 0);

/** Une adresse, un titre et un détail : quelques centaines d'octets. */
const MAX_HIT = 4_000;

/** Signal envoyé par les vrais navigateurs (POST /api/hit) : page vue ou événement. */
export async function recordHit(request: Request, env: AnalyticsEnv): Promise<Response> {
    const done = new Response(null, { status: 204 });
    if (request.method !== 'POST' || !env.ANALYTICS || isRented(request)) return done;
    // Un autre site ne peut pas gonfler les chiffres.
    const origin = request.headers.get('origin');
    if (!origin || ![siteOrigin(env), new URL(request.url).origin].includes(origin)) return done;
    if (!await allowed(env.ACCOUNT_LIMIT, `hit:${rateLimitKey(request)}`).catch(() => true)) return done;
    const raw = await readText(request, MAX_HIT).catch(() => null);
    if (!raw) return done;
    let body: { path?: unknown; title?: unknown; ref?: unknown; arrival?: unknown; event?: unknown; detail?: unknown; seconds?: unknown };
    try { body = JSON.parse(raw); } catch { return done; }
    const address = typeof body.path === 'string' && body.path.startsWith('/') ? URL.parse(body.path, 'https://sakugaa.com') : null;
    // Les pages deviennent des liens dans /admin : aucune ne doit mener ailleurs.
    if (address?.origin !== 'https://sakugaa.com' || address.pathname.startsWith('//')) return done;
    if (await isAdmin(request, env)) return done;

    const person = await visitor(env, request);
    const path = cut(address.pathname, 200);
    if (body.event === 'time') {
        const seconds = Math.round(Number(body.seconds));
        if (seconds >= 0) await saveStep(env, request, { visitor: person, kind: 'time', path, detail: '', title: '', seconds: Math.min(MAX_SECONDS, seconds), source: '' });
        return done;
    }
    const event = typeof body.event === 'string' && EVENTS.has(body.event) ? body.event : null;
    const detail = typeof body.detail === 'string' ? cut(body.detail.trim(), 200) : '';
    const source = !event && body.arrival === true ? sourceOf(address, body.ref) : '';
    const title = typeof body.title === 'string' ? cut(body.title.replace(/\s*\|\s*Sakugaa$/, ''), 150) : '';
    env.ANALYTICS.writeDataPoint({
        indexes: [event ? 'event' : 'view'],
        blobs: [event ?? 'view', path, event ? detail : searchOf(address), country(request), botLabel(request), person, source, title, ...(event ? [] : [city(request), deviceOf(request), browserOf(request), systemOf(request), languageOf(request)])],
        doubles: [0],
    });
    if (!event || !QUIET.has(event)) await saveStep(env, request, { visitor: person, kind: event ?? 'view', path, detail: event ? detail : searchOf(address), title, seconds: 0, source });
    return done;
}

/** Étape d'une visite. Les robots n'en ont pas. */
async function saveStep(env: AnalyticsEnv, request: Request, step: Pick<Parameters<typeof recordStep>[1], 'visitor' | 'kind' | 'path' | 'detail' | 'title' | 'seconds' | 'source'>) {
    if (!env.DB || botLabel(request)) return;
    try {
        if (await withinBudget(request, env, 'step')) await recordStep(env.DB, { ...step, country: country(request), device: deviceOf(request) });
    } catch (error) {
        console.error('Visite', error instanceof Error ? error.message : error);
    }
}

/** Événement noté par le serveur lui-même (message de contact…). */
export function recordServerEvent(env: AnalyticsEnv, request: Request, name: string, detail = '') {
    env.ANALYTICS?.writeDataPoint({
        indexes: ['event'],
        blobs: [name, new URL(request.url).pathname, cut(detail, 200), country(request), botLabel(request)],
        doubles: [0],
    });
}

/* ---------- Relecture ---------- */

type Row = Record<string, string | number>;

/** Requête SQL sur Analytics Engine. */
export async function sql(env: AnalyticsEnv, query: string): Promise<Row[]> {
    const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${env.CF_ACCOUNT_ID}/analytics_engine/sql`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${env.CF_ANALYTICS_TOKEN}` },
        body: query,
    });
    if (!res.ok) throw new Error(`Analytics Engine ${res.status}: ${(await res.text()).slice(0, 200)}`);
    return ((await res.json()) as { data: Row[] }).data;
}

/** Résultats des appels du Worker vus par Cloudflare, dont ceux que le Worker ne voit pas (calcul dépassé…). */
async function outcomes(env: AnalyticsEnv, from: Date, to = new Date()): Promise<{ date: string; status: string; requests: number }[]> {
    const query = `query($account: String!, $from: Time!, $to: Time!) {
        viewer { accounts(filter: { accountTag: $account }) {
            workersInvocationsAdaptive(limit: 10000, filter: { scriptName: "sakugaa", datetime_geq: $from, datetime_leq: $to }) {
                sum { requests }
                dimensions { date: datetimeHour status }
            }
        } }
    }`;
    const res = await fetch('https://api.cloudflare.com/client/v4/graphql', {
        method: 'POST',
        headers: { Authorization: `Bearer ${env.CF_ANALYTICS_TOKEN}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, variables: { account: env.CF_ACCOUNT_ID, from: from.toISOString(), to: to.toISOString() } }),
    });
    const data = await res.json() as {
        data?: { viewer: { accounts: { workersInvocationsAdaptive: { sum: { requests: number }; dimensions: { date: string; status: string } }[] }[] } };
        errors?: { message: string }[] | null;
    };
    if (!res.ok || data.errors?.length || !data.data) throw new Error(`GraphQL: ${data.errors?.[0]?.message ?? res.status}`);
    return (data.data.viewer.accounts[0]?.workersInvocationsAdaptive ?? [])
        .map(row => ({ date: row.dimensions.date, status: row.dimensions.status, requests: row.sum.requests }));
}

const n = (value: unknown) => Number(value) || 0;
const shares = (rows: Row[]): Share[] => rows.map(row => ({ name: String(row.name), count: n(row.n) }));
/** Coupures faites par Cloudflare : le site ne peut pas les noter lui-même. */
const CUT = new Set(['exceededResources', 'exceededCpu', 'exceededMemory', 'loadShed']);

const DAY = 86_400;
const HOUR = 3_600;
/** Premier jour compté en entier (19 décembre 2026, minuit à Paris) : avant, une comparaison serait fausse. */
export const COMPLETE_SINCE = 1_797_634_800;

/** Date d'une réponse SQL (« 2026-12-18 09:15:00 », temps universel) en ISO. */
const isoOf = (value: unknown) => `${String(value).replace(' ', 'T').slice(0, 19)}Z`;
const later = (a: string, b: string) => a > b ? a : b;

/** Un problème est « en cours » s'il est revenu depuis la dernière mise en ligne, et il y a moins de 6 heures. */
const CURRENT_HOURS = 6;
function currentSince(env: AnalyticsEnv): string {
    const recent = new Date(Date.now() - CURRENT_HOURS * HOUR * 1000).toISOString();
    const deployed = env.VERSION?.timestamp ? new Date(env.VERSION.timestamp) : null;
    return deployed && !Number.isNaN(deployed.getTime()) ? later(recent, deployed.toISOString()) : recent;
}

async function settle<T>(task: Promise<T>, fallback: T, problems: string[], label: string): Promise<T> {
    try {
        return await task;
    } catch (error) {
        problems.push(`${label}: ${error instanceof Error ? error.message : 'erreur'}`);
        return fallback;
    }
}

export interface Share { name: string; count: number }
/** La période d'avant, de même durée ; null tant qu'elle n'a pas été comptée en entier. « slots » : visiteurs par tranche, dans l'ordre de « daily ». */
interface Before extends Range { visitors: number; views: number; searches: number; visits: VisitStats | null; slots: number[] }
/** Les champs en plus sont absents des anciens résumés. « small » : miniatures remplacées par celle de Sakugabooru. « first » et « last » : tranches, « active » : nombre de tranches où il est venu. */
export interface Robot extends Share { pages?: number; distinct?: number; images?: number; small?: number; refused?: number; first?: string; last?: string; active?: number }

export interface Stats {
    /** Vrai sur une journée : « daily » contient alors des heures. */
    hourly: boolean;
    /** Dates de la période ; absentes des anciens résumés, comme « before ». */
    range?: Range;
    before?: Before | null;
    configured: boolean;
    problems: string[];
    /** Mise en ligne de la version actuelle, en ISO ; vide si inconnue. */
    deployedAt: string;
    visits: VisitStats | null;
    /** Personnes sur le site dans la dernière demi-heure ; absent des anciens résumés. */
    active?: number;
    totals: { visitors: number; views: number; humanRequests: number; botRequests: number; humanErrors: number; botErrors: number; searches: number; compares: number; emptySearches: number; contacts: number; accounts: number; comments: number; favorites: number; totalAccounts: number; totalFavorites: number };
    daily: { day: string; visitors: number; views: number; humans: number; bots: number; humanErrors: number; botErrors: number; cut: number; accounts: number; comments: number }[];
    pages: (Omit<Watched, 'people'> & { people?: number })[];
    /** Scènes les plus vues, recherches et ce qui monte ; absents des anciens résumés. */
    clips?: Watched[];
    rising?: Rising[] | null;
    /** Absent des anciens résumés, ou si la base n'a pas répondu. */
    likes?: LikeStats | null;
    /** Comparateur : ouvert par un lien (accueil, Updates) ou depuis un clip, et pages où il est proposé. */
    comparisons?: { link: number; clip: number; offered: number };
    /** Le grand plan de l'accueil : personnes qui l'ont eu à l'écran, qui y ont touché, et à quoi. Absent des anciens résumés. */
    showcase?: { seen: number; touched: number; on: Share[] };
    /** For you, et les collections gardées sur les comptes. Absents des anciens résumés. */
    feed?: FeedStats;
    collections?: { total: number; open: number } | null;
    searches: (Omit<Searched, 'people'> & { people?: number })[];
    /** « last » : dernière fois, en secondes ; absent des anciens résumés. */
    empty: { query: string; count: number; last?: number }[];
    /** Les recherches vides d'avant cette date sont rangées : elles ne reviennent que si quelqu'un les refait. */
    tidiedAt?: number;
    /** Texte tapé et étiquettes trouvées ; absent des anciens résumés. */
    typed?: { query: string; count: number }[];
    referrers: { host: string; count: number }[];
    countries: { country: string; count: number }[];
    cities: { city: string; country: string; count: number }[];
    devices: { device: string; count: number }[];
    browsers?: Share[];
    systems?: Share[];
    languages?: Share[];
    bots: Robot[];
    /** Miniatures extraites, par demandeur : vide pour les humains, « internal » quand une page les prépare. Absents des anciens résumés. */
    made?: Share[];
    /** Extractions du jour (temps universel) et plafond. */
    budget?: { day: string; used: number; limit: number }[];
    /** Requêtes sans robot annoncé, par opérateur ou hébergeur. */
    networks?: Share[];
    /** « last » : quart d'heure de la dernière fois, en ISO. « recent » : combien de fois depuis que c'est « en cours » (voir currentSince), chez les humains. */
    errors: { status: number; kind: string; path: string; note: string; humans: number; bots: number; last: string; recent: number }[];
    /** « path » : le cas le plus récent. */
    notes: { note: string; humans: number; bots: number; last: string; path: string; recent: number }[];
    /** Derniers comptes créés : le pseudo est public, la base ne contient ni nom réel ni e-mail. */
    members: { name: string | null; createdAt: number }[];
    outcomes: { status: string; requests: number; recent: number }[] | null;
}

/** Au-delà, les pages vues par une seule personne sont laissées de côté. */
const MAX_VIEWS = 30_000;
const MAX_LIST = 300;

type D1 = NonNullable<AnalyticsEnv['DB']>;
const TIDIED = 'empty';
async function tidiedSince(db: D1): Promise<number> {
    await prepareTables(db);
    return (await db.prepare('SELECT at FROM marks WHERE name = ?').bind(TIDIED).first<{ at: number }>())?.at ?? 0;
}

/** Range les recherches vides vues jusqu'ici, après une correction par exemple. */
export async function tidyEmpty(db: D1): Promise<void> {
    await prepareTables(db);
    await db.prepare('INSERT OR REPLACE INTO marks (name, at) VALUES (?, ?)').bind(TIDIED, Math.floor(Date.now() / 1000)).run();
}

/** Recherches vides, une ligne par minute → une par recherche. Une recherche revenue ne compte que ses nouvelles fois. */
function emptyList(rows: Row[], tidiedAt: number): Stats['empty'] {
    const list = new Map<string, { query: string; count: number; last: number }>();
    for (const row of rows) {
        const at = Date.parse(isoOf(row.slot)) / 1000;
        const query = String(row.query);
        const known = list.get(query);
        if (!known) list.set(query, { query, count: n(row.n), last: at });
        else if (known.last < tidiedAt || at >= tidiedAt) known.count += n(row.n);
    }
    return [...list.values()].sort((a, b) => Number(b.last >= tidiedAt) - Number(a.last >= tidiedAt) || b.count - a.count).slice(0, MAX_LIST);
}

/** Visiteurs, pages et recherches de la période d'avant, pour comparer. */
function beforeTotals(rows: Row[], hourly: boolean, count: number, since: number): Pick<Before, 'visitors' | 'views' | 'searches' | 'slots'> {
    const size = hourly ? HOUR : DAY;
    const people = Array.from({ length: count }, () => new Set<unknown>());
    for (const row of rows) {
        const start = Date.parse(`${slotOf(row.day, hourly)}${hourly ? ':00' : 'T00:00'}:00Z`) / 1000;
        people[Math.round((start - since) / size)]?.add(row.visitor);
    }
    const sum = (list: Row[]) => list.reduce((total, row) => total + n(row.n), 0);
    return { visitors: new Set(rows.map(row => row.visitor)).size, views: sum(rows), searches: sum(rows.filter(row => row.query)), slots: people.map(set => set.size) };
}

/** Ce que fait chaque robot : pages lues, images demandées, refus, et depuis quand. */
function robotList(rows: Row[], pages: Row[], hourly: boolean): Robot[] {
    const list = new Map<string, Required<Robot> & { slots: Set<string> }>();
    for (const row of rows) {
        const name = String(row.bot), slot = slotOf(row.slot, hourly), count = n(row.n), status = n(row.status);
        if (name === INTERNAL) continue;
        const robot = list.get(name) ?? { name, count: 0, pages: 0, distinct: n(pages.find(page => page.bot === name)?.n), images: 0, small: 0, refused: 0, first: slot, last: slot, active: 0, slots: new Set<string>() };
        list.set(name, robot);
        robot.count += count;
        if (row.kind === 'page' || row.kind === 'nav') robot.pages += count;
        if (row.kind === 'frame') robot.images += count;
        if (row.kind === 'frame' && status === 302) robot.small += count;
        if (status >= 400) robot.refused += count;
        if (slot < robot.first) robot.first = slot;
        robot.last = later(robot.last, slot);
        robot.active = robot.slots.add(slot).size;
    }
    return [...list.values()].sort((a, b) => b.count - a.count).slice(0, 20).map(({ slots: _, ...robot }) => robot);
}

/** Des personnes, et non des clics : chacune ne compte qu'une fois par jour. */
function showcaseStats(rows: Row[]): NonNullable<Stats['showcase']> {
    const touches = rows.filter(row => row.name === 'showcase');
    const people = (list: Row[]) => new Set(list.map(row => row.visitor)).size;
    return {
        seen: people(rows),
        touched: people(touches),
        on: [...Map.groupBy(touches, row => String(row.what))].map(([name, list]) => ({ name, count: people(list) })).sort((a, b) => b.count - a.count),
    };
}

export async function collectStats(env: AnalyticsEnv, id: PeriodId): Promise<Stats> {
    const problems: string[] = [];
    const { since, until, hourly, before, slots } = periodOf(id, Math.floor(Date.now() / 1000));
    const during = (range: Range) => `timestamp >= toDateTime(${range.since}) AND timestamp < toDateTime(${range.until})`;
    const period = during({ since, until });
    const comparable = before.since >= COMPLETE_SINCE;
    const day = `toStartOfInterval(timestamp, INTERVAL '1' ${hourly ? 'HOUR' : 'DAY'})`;
    const quarter = `toStartOfInterval(timestamp, INTERVAL '15' MINUTE)`;
    const current = currentSince(env);
    const configured = Boolean(env.CF_ANALYTICS_TOKEN && env.CF_ACCOUNT_ID);
    const q = (label: string, query: string) => configured ? settle(sql(env, query), [], problems, label) : Promise.resolve([] as Row[]);
    const perView = (label: string, column: string) => q(label, `SELECT ${column} AS name, SUM(_sample_interval) AS n FROM ${DATASET} WHERE index1 = 'view' AND blob5 = '' AND ${column} != '' AND ${period} GROUP BY name ORDER BY n DESC LIMIT 10`);
    const db = env.DB!;
    const perDay = (table: string, column: string) => settle(
        db.prepare(`SELECT strftime('${hourly ? '%Y-%m-%dT%H' : '%Y-%m-%d'}', ${column}, 'unixepoch') AS day, count(*) AS n FROM ${table} WHERE ${column} >= ? AND ${column} < ? GROUP BY day`).bind(since, until).all<{ day: string; n: number }>().then(r => r.results),
        [], problems, table,
    );

    const [requests, visitors, views, earlier, origins, events, empty, typed, showcase, referrers, countries, cities, devices, browsers, systems, languages, errors, notes, users, comments, totalFavorites, totalAccounts, cloud, members, visits, visitsBefore, active, tidiedAt, robots, robotPages, made, networks, likes, feed, collections, budget] = await Promise.all([
        q('requêtes', `SELECT ${day} AS day, blob5 AS bot, double1 >= 500 AS failed, SUM(_sample_interval) AS n FROM ${DATASET} WHERE index1 = 'req' AND ${period} GROUP BY day, bot, failed`),
        q('visiteurs', `SELECT ${day} AS day, blob6 AS visitor, SUM(_sample_interval) AS n FROM ${DATASET} WHERE index1 = 'view' AND blob5 = '' AND ${period} GROUP BY day, visitor LIMIT 50000`),
        q('pages', `SELECT blob2 AS path, blob8 AS title, blob3 AS query, blob6 AS visitor, SUM(_sample_interval) AS n FROM ${DATASET} WHERE index1 = 'view' AND blob5 = '' AND ${period} GROUP BY path, title, query, visitor ORDER BY n DESC LIMIT ${MAX_VIEWS}`),
        comparable ? q('période précédente', `SELECT blob2 AS path, blob3 AS query, blob6 AS visitor, ${day} AS day, SUM(_sample_interval) AS n FROM ${DATASET} WHERE index1 = 'view' AND blob5 = '' AND ${during(before)} GROUP BY path, query, visitor, day ORDER BY n DESC LIMIT ${MAX_VIEWS}`) : Promise.resolve([]),
        q('comparaisons', `SELECT blob3 AS origin, SUM(_sample_interval) AS n FROM ${DATASET} WHERE index1 = 'event' AND blob1 = 'compare' AND blob5 = '' AND ${period} GROUP BY origin`),
        q('événements', `SELECT blob1 AS name, SUM(_sample_interval) AS n FROM ${DATASET} WHERE index1 = 'event' AND blob5 = '' AND ${period} GROUP BY name`),
        q('sans résultat', `SELECT blob3 AS query, toStartOfInterval(timestamp, INTERVAL '1' MINUTE) AS slot, SUM(_sample_interval) AS n FROM ${DATASET} WHERE index1 = 'event' AND blob1 = 'empty' AND blob5 = '' AND ${period} GROUP BY query, slot ORDER BY slot DESC LIMIT 5000`),
        q('textes tapés', `SELECT blob3 AS query, SUM(_sample_interval) AS n FROM ${DATASET} WHERE index1 = 'event' AND blob1 = 'search' AND blob5 = '' AND ${period} GROUP BY query ORDER BY n DESC LIMIT 300`),
        q('plan de l\'accueil', `SELECT blob1 AS name, blob3 AS what, blob6 AS visitor, SUM(_sample_interval) AS n FROM ${DATASET} WHERE index1 = 'event' AND (blob1 = 'showcase' OR blob1 = 'showcase-seen') AND blob5 = '' AND ${period} GROUP BY name, what, visitor LIMIT 50000`),
        q('provenances', `SELECT blob7 AS host, SUM(_sample_interval) AS n FROM ${DATASET} WHERE index1 = 'view' AND blob5 = '' AND blob7 != '' AND ${period} GROUP BY host ORDER BY n DESC LIMIT 10`),
        q('pays', `SELECT blob4 AS country, SUM(_sample_interval) AS n FROM ${DATASET} WHERE index1 = 'view' AND blob5 = '' AND ${period} GROUP BY country ORDER BY n DESC LIMIT 10`),
        q('villes', `SELECT blob9 AS city, blob4 AS country, blob6 AS visitor, SUM(_sample_interval) AS n FROM ${DATASET} WHERE index1 = 'view' AND blob5 = '' AND blob9 != '' AND ${period} GROUP BY city, country, visitor ORDER BY n DESC LIMIT ${MAX_VIEWS}`),
        q('appareils', `SELECT blob10 AS device, SUM(_sample_interval) AS n FROM ${DATASET} WHERE index1 = 'view' AND blob5 = '' AND blob10 != '' AND ${period} GROUP BY device ORDER BY n DESC`),
        perView('navigateurs', 'blob11'),
        perView('systèmes', 'blob12'),
        perView('langues', 'blob13'),
        q('erreurs', `SELECT double1 AS status, blob1 AS kind, blob2 AS path, blob3 AS note, blob5 AS bot, ${quarter} AS slot, SUM(_sample_interval) AS n FROM ${DATASET} WHERE index1 = 'req' AND double1 >= 500 AND ${period} GROUP BY status, kind, path, note, bot, slot ORDER BY slot DESC LIMIT 2000`),
        q('notes', `SELECT blob3 AS note, blob2 AS path, blob5 AS bot, ${quarter} AS slot, SUM(_sample_interval) AS n FROM ${DATASET} WHERE index1 = 'req' AND blob3 != '' AND double1 < 500 AND ${period} GROUP BY note, path, bot, slot ORDER BY slot DESC LIMIT 5000`),
        perDay('users', 'created_at'),
        perDay('comments', 'created_at'),
        settle(db.prepare('SELECT count(*) AS n FROM favorites').first<{ n: number }>().then(row => row?.n ?? 0), 0, problems, 'favoris'),
        settle(db.prepare('SELECT count(*) AS n FROM users').first<{ n: number }>().then(row => row?.n ?? 0), 0, problems, 'comptes'),
        configured ? settle(outcomes(env, new Date(since * 1000), new Date(until * 1000)), null, problems, 'Cloudflare') : Promise.resolve(null),
        settle(db.prepare('SELECT name, created_at AS createdAt FROM users ORDER BY created_at DESC LIMIT 20').all<Stats['members'][number]>().then(r => r.results), [], problems, 'pseudos'),
        settle<VisitStats | null>(collectVisits(db, { since, until }), null, problems, 'visites'),
        comparable ? settle<VisitStats | null>(collectVisits(db, before), null, problems, 'visites d\'avant') : null,
        settle(countActive(db), 0, problems, 'en ce moment'),
        settle(tidiedSince(db), 0, problems, 'recherches rangées'),
        q('robots', `SELECT blob5 AS bot, blob1 AS kind, double1 AS status, ${day} AS slot, SUM(_sample_interval) AS n FROM ${DATASET} WHERE index1 = 'req' AND blob5 != '' AND ${period} GROUP BY bot, kind, status, slot ORDER BY n DESC LIMIT 10000`),
        q('pages des robots', `SELECT blob5 AS bot, count(DISTINCT blob2) AS n FROM ${DATASET} WHERE index1 = 'req' AND blob1 = 'page' AND blob5 != '' AND ${period} GROUP BY bot`),
        q('miniatures', `SELECT blob5 AS name, SUM(_sample_interval * double2) AS n FROM ${DATASET} WHERE index1 = 'req' AND double2 > 0 AND ${period} GROUP BY name ORDER BY n DESC LIMIT 15`),
        q('réseaux', `SELECT blob7 AS name, SUM(_sample_interval) AS n FROM ${DATASET} WHERE index1 = 'req' AND blob5 = '' AND blob7 != '' AND ${period} GROUP BY name ORDER BY n DESC LIMIT 15`),
        settle<LikeStats | null>(likeStats(db, since, until, env.ADMIN_ID ?? ''), null, problems, 'likes'),
        q('For you', `SELECT blob3 AS what, blob6 AS visitor, SUM(_sample_interval) AS n FROM ${DATASET} WHERE index1 = 'event' AND blob1 = 'feed' AND blob5 = '' AND ${period} GROUP BY what, visitor LIMIT 50000`),
        settle<NonNullable<Stats['collections']> | null>(collectionTotals(db), null, problems, 'collections'),
        // La table n'existe qu'après la première extraction.
        db.prepare('SELECT day, used FROM frame_budget ORDER BY day DESC LIMIT 7').all<{ day: string; used: number }>().then(r => r.results, () => []),
    ]);

    const daily = new Map(slots.map(d => [d, { day: d, visitors: 0, views: 0, humans: 0, bots: 0, humanErrors: 0, botErrors: 0, cut: 0, accounts: 0, comments: 0 }]));
    for (const row of requests) {
        if (row.bot === INTERNAL) continue;
        const entry = daily.get(slotOf(row.day, hourly));
        const human = !row.bot;
        const failed = n(row.failed) === 1;
        if (!entry) continue;
        entry[human ? 'humans' : 'bots'] += n(row.n);
        if (failed) entry[human ? 'humanErrors' : 'botErrors'] += n(row.n);
    }
    // L'empreinte change chaque jour : sur une journée, elle ne compte qu'une fois même si la personne revient.
    const people = new Set<string>();
    for (const row of visitors) {
        const entry = daily.get(slotOf(row.day, hourly));
        if (!entry) continue;
        people.add(String(row.visitor));
        entry.visitors += 1;
        entry.views += n(row.n);
    }
    for (const [rows, field] of [[users, 'accounts'], [comments, 'comments']] as const) {
        for (const row of rows) {
            const entry = daily.get(row.day);
            if (entry) entry[field] += row.n;
        }
    }

    const grouped = new Map<string, Stats['errors'][number]>();
    for (const row of errors) {
        const key = `${row.status}|${row.path}|${row.note}`;
        const entry = grouped.get(key) ?? { status: n(row.status), kind: String(row.kind), path: String(row.path), note: String(row.note), humans: 0, bots: 0, last: '', recent: 0 };
        entry[row.bot ? 'bots' : 'humans'] += n(row.n);
        if (!row.bot && isoOf(row.slot) >= current) entry.recent += n(row.n);
        entry.last = later(entry.last, isoOf(row.slot));
        grouped.set(key, entry);
    }
    const noteMap = new Map<string, Stats['notes'][number]>();
    for (const row of notes) {
        const entry = noteMap.get(String(row.note)) ?? { note: String(row.note), humans: 0, bots: 0, last: '', path: '', recent: 0 };
        entry[row.bot ? 'bots' : 'humans'] += n(row.n);
        if (isoOf(row.slot) >= current) entry.recent += n(row.n);
        if (isoOf(row.slot) >= entry.last) entry.path = String(row.path);
        entry.last = later(entry.last, isoOf(row.slot));
        noteMap.set(entry.note, entry);
    }
    const cloudTotals = new Map<string, { requests: number; recent: number }>();
    for (const row of cloud ?? []) {
        const total = cloudTotals.get(row.status) ?? { requests: 0, recent: 0 };
        total.requests += row.requests;
        if (isoOf(row.date) >= current) total.recent += row.requests;
        cloudTotals.set(row.status, total);
        const entry = daily.get(slotOf(row.date, hourly));
        if (entry && CUT.has(row.status)) entry.cut += row.requests;
    }

    const seen = (list: Row[]): ViewRow[] => list.map(row => ({ path: String(row.path), title: String(row.title ?? ''), query: String(row.query), visitor: String(row.visitor), n: n(row.n) }));
    const viewed = seen(views);
    const event = (name: string) => n(events.find(row => row.name === name)?.n);
    const rows = [...daily.values()];
    const sum = (field: keyof Stats['daily'][number]) => rows.reduce((total, row) => total + (row[field] as number), 0);

    return {
        hourly,
        range: { since, until },
        before: comparable ? { ...before, visits: visitsBefore, ...beforeTotals(earlier, hourly, slots.length, before.since) } : null,
        configured,
        problems,
        deployedAt: env.VERSION?.timestamp ?? '',
        visits,
        active,
        totals: {
            visitors: people.size, views: sum('views'), humanRequests: sum('humans'), botRequests: sum('bots'),
            humanErrors: sum('humanErrors'), botErrors: sum('botErrors'),
            searches: viewed.reduce((total, row) => total + (row.query ? row.n : 0), 0), compares: event('compare'), emptySearches: event('empty'), contacts: event('contact'),
            accounts: sum('accounts'), comments: sum('comments'), totalAccounts, totalFavorites,
            // Cœurs cliqués, avec ou sans compte : les favoris enregistrés ne montrent que ceux des comptes.
            favorites: event('favorite'),
        },
        daily: rows,
        pages: watched(viewed, 15),
        clips: watched(viewed, 100, '/clips/'),
        rising: rising(viewed, seen(earlier), 15),
        likes: likes && { ...likes, clips: likes.clips.map(clip => ({ ...clip, title: viewed.find(row => row.title && row.path === `/clips/${clip.id}`)?.title ?? '' })) },
        comparisons: {
            link: n(origins.find(row => row.origin === 'link')?.n), clip: origins.reduce((total, row) => total + (row.origin === 'link' ? 0 : n(row.n)), 0),
            offered: event('comparable'),
        },
        showcase: showcaseStats(showcase),
        feed: feedStats(feed.map(row => ({ what: String(row.what), visitor: String(row.visitor), n: n(row.n) }))),
        collections,
        searches: searched(viewed, MAX_LIST),
        empty: emptyList(empty, tidiedAt),
        tidiedAt,
        typed: typed.map(row => ({ query: String(row.query), count: n(row.n) })),
        referrers: referrers.map(row => ({ host: String(row.host), count: n(row.n) })),
        countries: countries.map(row => ({ country: String(row.country) || '?', count: n(row.n) })),
        cities: cityList(cities.map(row => ({ city: String(row.city), country: String(row.country), visitor: String(row.visitor), n: n(row.n) })), 10),
        devices: devices.map(row => ({ device: String(row.device), count: n(row.n) })),
        browsers: shares(browsers),
        systems: shares(systems),
        languages: shares(languages),
        bots: robotList(robots, robotPages, hourly),
        made: shares(made),
        budget: budget.map(row => ({ ...row, limit: Number(env.FRAME_DAILY_LIMIT ?? DEFAULT_LIMIT) })),
        networks: shares(networks),
        errors: [...grouped.values()].sort((a, b) => b.recent - a.recent || b.humans - a.humans || b.bots - a.bots).slice(0, 30),
        notes: [...noteMap.values()].sort((a, b) => b.humans + b.bots - a.humans - a.bots).slice(0, 15),
        members,
        outcomes: cloud ? [...cloudTotals].map(([status, counts]) => ({ status, ...counts })).sort((a, b) => b.requests - a.requests) : null,
    };
}

/* ---------- Résumés ---------- */

const QUARTER = 900;
const SNAPSHOT_DAYS = 90;

/** Qui appelle : pays, réseaux, versions HTTP, navigateurs et pages, pour reconnaître un robot qui se cache. */
async function callers(env: AnalyticsEnv, period: string): Promise<Record<string, Row[]>> {
    const columns = { pays: 'blob4', reseaux: 'blob7', http: 'blob6', navigateurs: 'blob8', pages: 'blob2' };
    const entries = await Promise.all(Object.entries(columns).map(async ([name, column]) => [name, await sql(env,
        `SELECT ${column} AS name, SUM(_sample_interval) AS n FROM ${DATASET} WHERE index1 = 'req' AND blob5 = '' AND ${column} != '' AND ${period} GROUP BY name ORDER BY n DESC LIMIT 8`).catch(() => [])] as const));
    return Object.fromEntries(entries);
}

/**
 * Toutes les 15 minutes, un résumé est gardé dans la base, avec les statistiques des 24 dernières heures
 * une fois par heure. Relu avec « npm run stats », sans passer par la page /admin.
 */
export async function saveSnapshot(env: AnalyticsEnv): Promise<void> {
    if (!env.DB) return;
    await prepareTables(env.DB);
    const now = Math.floor(Date.now() / 1000);
    // Même si les statistiques ne peuvent plus être lues, les anciennes données sont effacées à temps.
    await env.DB.batch([
        env.DB.prepare('DELETE FROM snapshots WHERE at < ?').bind(now - SNAPSHOT_DAYS * DAY),
        env.DB.prepare('DELETE FROM steps WHERE at < ?').bind(now - KEEP_DAYS * DAY),
    ]);
    if (!env.CF_ANALYTICS_TOKEN || !env.CF_ACCOUNT_ID) return;
    const at = Math.floor(Date.now() / 1000 / QUARTER) * QUARTER;
    const period = `timestamp >= toDateTime(${at - QUARTER}) AND timestamp < toDateTime(${at})`;
    const problems: string[] = [];
    const [requests, incidents, who, cloud, day] = await Promise.all([
        settle(sql(env, `SELECT blob5 AS bot, double1 AS status, SUM(_sample_interval) AS n FROM ${DATASET} WHERE index1 = 'req' AND ${period} GROUP BY bot, status ORDER BY n DESC LIMIT 60`), [], problems, 'requêtes'),
        settle(sql(env, `SELECT double1 AS status, blob2 AS path, blob3 AS note, blob5 AS bot, blob8 AS browser, blob9 AS version, SUM(_sample_interval) AS n FROM ${DATASET} WHERE index1 = 'req' AND (double1 >= 500 OR blob3 != '') AND ${period} GROUP BY status, path, note, bot, browser, version ORDER BY status DESC, n DESC LIMIT 25`), [], problems, 'incidents'),
        callers(env, period),
        settle(outcomes(env, new Date(Date.now() - HOUR * 1000)), [], problems, 'Cloudflare'),
        at % HOUR === 0 ? settle<Stats | null>(collectStats(env, 'last24'), null, problems, '24 heures') : null,
    ]);
    // Sans les pseudos : un compte supprimé doit disparaître tout de suite.
    if (day) day.members = [];
    // Une copie par heure : seulement le haut des listes.
    if (day) Object.assign(day, { searches: day.searches.slice(0, 60), empty: day.empty.slice(0, 60), typed: day.typed?.slice(0, 100), clips: day.clips?.slice(0, 30) });
    const quarter = { version: env.VERSION?.id ?? '', deployedAt: env.VERSION?.timestamp ?? '', requests, incidents, callers: who, cloudflareLastHour: cloud, problems };
    await env.DB.prepare('INSERT OR REPLACE INTO snapshots (at, quarter, day) VALUES (?, ?, ?)').bind(at, JSON.stringify(quarter), day && JSON.stringify(day)).run();
}

/* ---------- Alertes ---------- */

const ALERT_PAUSE = 3_600;
/** Au-delà, une erreur chez les vrais visiteurs mérite un mail. */
const HUMAN_ERRORS = 10;
const HUMAN_ERROR_RATE = 0.05;
/** Afflux : au moins ce nombre de requêtes en 15 minutes, et 8 fois la moyenne de la veille. */
const SURGE_MIN = 3_000;
const SURGE_FACTOR = 8;
/** Sans 2 heures de données, la moyenne ne veut rien dire : pas d'alerte. */
const SURGE_HISTORY = 8;
/** Requêtes coupées par Cloudflare en 15 minutes (calcul ou mémoire). */
const CPU_KILLS = 40;

/** Toutes les 15 minutes : un mail s'il se passe quelque chose d'anormal, au plus un par heure et par sujet. */
export async function checkAlerts(env: AnalyticsEnv): Promise<void> {
    if (!env.CF_ANALYTICS_TOKEN || !env.CF_ACCOUNT_ID || !env.DB || !env.EMAIL || !env.CONTACT_EMAIL) return;
    const recent = `index1 = 'req' AND timestamp > NOW() - INTERVAL '15' MINUTE`;
    const [now15, day, failing, cloud] = await Promise.all([
        sql(env, `SELECT blob5 AS bot, double1 >= 500 AS failed, SUM(_sample_interval) AS n FROM ${DATASET} WHERE ${recent} GROUP BY bot, failed`),
        sql(env, `SELECT toStartOfInterval(timestamp, INTERVAL '15' MINUTE) AS slot, blob5 AS bot, SUM(_sample_interval) AS n FROM ${DATASET} WHERE index1 = 'req' AND timestamp > NOW() - INTERVAL '1' DAY AND timestamp <= NOW() - INTERVAL '15' MINUTE GROUP BY slot, bot`).catch(() => []),
        sql(env, `SELECT double1 AS status, blob2 AS path, blob3 AS note, blob5 AS bot, SUM(_sample_interval) AS n FROM ${DATASET} WHERE ${recent} AND double1 >= 500 GROUP BY status, path, note, bot ORDER BY n DESC LIMIT 10`),
        outcomes(env, new Date(Date.now() - 15 * 60_000)).catch(() => []),
    ]);

    let humans = 0, humanErrors = 0, total = 0;
    const robots = new Map<string, number>();
    const counted = (row: Row) => row.bot !== INTERNAL && !String(row.bot).includes(SEARCH_ENGINE);
    for (const row of now15.filter(counted)) {
        total += n(row.n);
        if (row.bot) robots.set(String(row.bot), (robots.get(String(row.bot)) ?? 0) + n(row.n));
        else {
            humans += n(row.n);
            if (n(row.failed) === 1) humanErrors += n(row.n);
        }
    }
    // Moyenne des seuls quarts d'heure qui ont des données.
    const past = day.filter(counted);
    const slots = new Set(past.map(row => row.slot)).size;
    const average = past.reduce((sum, row) => sum + n(row.n), 0) / Math.max(1, slots);
    const killed = cloud.filter(row => CUT.has(row.status)).reduce((sum, row) => sum + row.requests, 0);

    const alerts: { kind: string; subject: string; lines: string[] }[] = [];
    if (humanErrors >= HUMAN_ERRORS && humanErrors >= humans * HUMAN_ERROR_RATE) {
        alerts.push({ kind: 'errors', subject: `${humanErrors} erreurs chez de vrais visiteurs`, lines: [
            `${humanErrors} requêtes de vrais visiteurs ont échoué (erreur serveur) sur ${humans} ces 15 dernières minutes.`,
            '', 'Les plus fréquentes :',
            ...failing.map(row => `- ${row.status} ${row.path}${row.note ? ` (${row.note})` : ''} : ${n(row.n)} fois, ${row.bot ? `robot ${row.bot}` : 'humains'}`),
        ] });
    }
    if (slots >= SURGE_HISTORY && total >= SURGE_MIN && total >= average * SURGE_FACTOR) {
        const top = [...robots].sort((a, b) => b[1] - a[1]).slice(0, 5);
        const who = await callers(env, `timestamp > NOW() - INTERVAL '15' MINUTE`);
        const labels = { pays: 'Pays', reseaux: 'Réseaux', http: 'Version HTTP', pages: 'Pages' };
        alerts.push({ kind: 'surge', subject: `afflux de ${total} requêtes en 15 minutes`, lines: [
            `${total} requêtes ces 15 dernières minutes, contre ${Math.round(average)} en moyenne par quart d'heure depuis 24 heures (Google, Bing et les appels du site à lui-même ne sont pas comptés).`,
            `Dont ${humans} de visiteurs et ${total - humans} de robots reconnus. Une attaque peut se faire passer pour des visiteurs.`,
            ...(top.length ? ['', 'Robots les plus actifs :', ...top.map(([name, count]) => `- ${name} : ${count}`)] : []),
            '', 'Qui appelle, hors robots reconnus :',
            ...Object.entries(labels).map(([key, label]) => `- ${label} : ${(who[key] ?? []).slice(0, 4).map(row => `${row.name} (${n(row.n)})`).join(', ') || 'inconnu'}`),
            '', 'Si ce sont des robots inconnus, tu peux les bloquer dans Cloudflare : sakugaa.com > Security > Security rules.',
        ] });
    }
    if (killed >= CPU_KILLS) {
        alerts.push({ kind: 'cpu', subject: `${killed} requêtes coupées par Cloudflare`, lines: [
            `Cloudflare a coupé ${killed} requêtes ces 15 dernières minutes : elles ont dépassé la limite de calcul ou de mémoire.`,
            'Cloudflare ne dit pas si c\'étaient des visiteurs ou des robots. Avec l\'offre payante, ça ne devrait presque jamais arriver : c\'est sans doute un problème dans le code.',
        ] });
    }
    if (!alerts.length) return;

    // Créée au premier besoin : elle ne garde que la date du dernier mail de chaque sujet.
    await env.DB.prepare('CREATE TABLE IF NOT EXISTS alerts (kind TEXT PRIMARY KEY, sent_at INTEGER NOT NULL)').run();
    const nowSeconds = Math.floor(Date.now() / 1000);
    for (const alert of alerts) {
        const last = await env.DB.prepare('SELECT sent_at FROM alerts WHERE kind = ?').bind(alert.kind).first<{ sent_at: number }>();
        if (last && nowSeconds - last.sent_at < ALERT_PAUSE) continue;
        await env.EMAIL.send({
            to: env.CONTACT_EMAIL,
            from: { email: 'contact@sakugaa.com', name: 'Sakugaa' },
            subject: `[Sakugaa] Alerte : ${alert.subject}`,
            text: [...alert.lines, '', 'Le détail : https://sakugaa.com/admin', '', 'Tu ne recevras pas d\'autre mail sur ce sujet pendant une heure.'].join('\n'),
        });
        await env.DB.prepare('INSERT INTO alerts (kind, sent_at) VALUES (?, ?) ON CONFLICT(kind) DO UPDATE SET sent_at = excluded.sent_at').bind(alert.kind, nowSeconds).run();
    }
}
