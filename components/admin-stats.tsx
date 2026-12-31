"use client";

import { Activity, CalendarDays, ChevronRight, Clapperboard, Columns2, LayoutDashboard, RotateCw, Search, Users, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { AdminDaily } from "@/components/admin-daily";
import { AdminEmpty, useEmptySearches } from "@/components/admin-empty";
import { AdminMatches } from "@/components/admin-matches";
import { AdminPosts } from "@/components/admin-posts";
import { AdminTags } from "@/components/admin-tags";
import { AdminRemoved } from "@/components/admin-removed";
import { AdminHealth, AdminTech, problemsOf } from "@/components/admin-tech";
import { button, Card, Chart, duration, Facts, fmt, HUMAN, moment, Nothing, plural, Ranking, Rankings, Section, Segments, share, Tile, Tiles, TwoColumns, words, type RankRow, type Versus } from "@/components/admin-ui";
import { PlaceTimes, VisitActions, VisitDurations, VisitGroups } from "@/components/admin-visits";
import { GoogleButton } from "@/components/google-button";
import { api, errorCode, useAccount } from "@/lib/account";
import type { Share, Stats } from "@/server/analytics";
import type { MatchRow } from "@/server/matches";
import type { TagList } from "@/server/clip-tags";
import type { PostList } from "@/server/posts";
import type { PageCount } from "@/server/visits";

const DEVICES: Record<string, string> = { mobile: 'Mobile', tablet: 'Tablette', desktop: 'Ordinateur' };
const SOURCES: Record<string, string> = { direct: 'Direct ou inconnu', 'chatgpt.com': 'ChatGPT', 't.co': 'X (t.co)' };
const languages = new Intl.DisplayNames('fr', { type: 'language', fallback: 'code' });
const regions = new Intl.DisplayNames('fr', { type: 'region', fallback: 'code' });
/** « T1 » (Tor) et les valeurs vides ne sont pas des pays. */
const country = (code: string) => /^[A-Z]{2}$/.test(code) ? regions.of(code) ?? code : code;

type Days = 'today' | 'yesterday' | '7' | '30';
/** « when » et « short » : le nom de la période d'avant, celle à laquelle on compare. */
const PERIODS: { id: Days; label: string; when: string; short: string }[] = [
    { id: 'today', label: 'Aujourd\'hui', when: 'hier', short: 'Hier' }, { id: 'yesterday', label: 'Hier', when: 'la veille', short: 'La veille' },
    { id: '7', label: '7 jours', when: 'avant', short: '7 jours avant' }, { id: '30', label: '30 jours', when: 'avant', short: '30 jours avant' },
];
const beforeOf = (days: Days) => PERIODS.find(({ id }) => id === days)!;
const dayName = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
const timeOnly = new Intl.DateTimeFormat('fr-FR', { hour: 'numeric', minute: '2-digit' });

/** « Samedi 19 décembre, de minuit à 23 h 47. Comparé à hier à la même heure. » */
function periodText(stats: Stats, days: Days): string {
    if (!stats.range) return '';
    const from = dayName.format(new Date(stats.range.since * 1000));
    const text = days === 'today' ? `${from}, de minuit à ${timeOnly.format(new Date(stats.range.until * 1000)).replace(':', ' h ')}`
        : days === 'yesterday' ? `${from}, toute la journée` : `du ${from} à maintenant`;
    const versus = !stats.before ? 'Pas encore de comparaison, la période d\'avant n\'a pas été comptée en entier.'
        : days === 'today' ? 'Comparé à hier à la même heure.' : days === 'yesterday' ? 'Comparé à la veille.' : `Comparé aux ${days} jours d'avant.`;
    return `${text[0]!.toUpperCase()}${text.slice(1)}. ${versus}`;
}

type Tab = 'jours' | 'apercu' | 'visiteurs' | 'contenu' | 'clips' | 'recherche' | 'technique';
const TABS: { id: Tab; label: string; icon: LucideIcon }[] = [
    { id: 'apercu', label: 'Aperçu', icon: LayoutDashboard },
    { id: 'jours', label: 'Jours', icon: CalendarDays },
    { id: 'visiteurs', label: 'Visiteurs', icon: Users },
    { id: 'contenu', label: 'Contenu', icon: Clapperboard },
    { id: 'clips', label: 'Clips', icon: Columns2 },
    { id: 'recherche', label: 'Recherche', icon: Search },
    { id: 'technique', label: 'Technique', icon: Activity },
];
/** De retour sur la page après ce temps, les chiffres sont relus. */
const STALE_MS = 5 * 60_000;

const pageRows = (rows: PageCount[] = []): RankRow[] => rows.map(row => ({ key: row.path + row.title, href: row.path, label: row.path === '/' ? 'Accueil' : row.title || row.path, value: row.visits }));
const shareRows = (rows: Share[] = []): RankRow[] => rows.map(row => ({ key: row.name, label: row.name, value: row.count }));
const queryRows = (rows: { query: string; count: number }[] = []): RankRow[] => rows.map(row => ({ key: row.query, label: words(row.query), value: row.count }));
/** Les recherches ont toutes la même adresse que la liste des clips. */
const NAMES: Record<string, string> = { '/': 'Accueil', '/animations': 'Clips et recherches' };
const watched = (row: { path: string; title: string; views: number; people?: number }): RankRow =>
    ({ key: row.path + row.title, href: row.path, label: NAMES[row.path] ?? (row.title || row.path), value: row.people ?? row.views, ...(row.people && { note: plural(row.views, 'vue') }) });

export function AdminStats() {
    const account = useAccount();
    if (account === undefined) return <p className="text-muted-foreground">Chargement…</p>;
    return account?.admin ? <Dashboard /> : <p className="text-muted-foreground">Cette page n&apos;existe pas.</p>;
}

/** Les chiffres d'une période, gardés quand on en change ; relus au retour sur la page. */
function useStats() {
    const [request, setRequest] = useState<{ days: Days; id: number }>({ days: 'today', id: 0 });
    const [answers, setAnswers] = useState<Partial<Record<Days, { stats: Stats; at: number }>>>({});
    const [done, setDone] = useState({ id: -1, problem: '' });
    useEffect(() => {
        let live = true;
        api<Stats>(`admin/stats?period=${request.days}`).then(stats => {
            if (!live) return;
            setAnswers(known => ({ ...known, [request.days]: { stats, at: Date.now() } }));
            setDone({ id: request.id, problem: '' });
        }, error => { if (live) setDone({ id: request.id, problem: errorCode(error) }); });
        return () => { live = false; };
    }, [request]);

    const answer = answers[request.days];
    const at = answer?.at;
    useEffect(() => {
        const back = () => { if (!document.hidden && at && Date.now() - at > STALE_MS) setRequest(({ days, id }) => ({ days, id: id + 1 })); };
        document.addEventListener('visibilitychange', back);
        return () => document.removeEventListener('visibilitychange', back);
    }, [at]);
    const loading = done.id !== request.id;
    return {
        days: request.days, stats: answer?.stats, at, loading, problem: loading ? '' : done.problem,
        show: (days: Days) => setRequest(({ id }) => ({ days, id: id + 1 })),
        refresh: () => setRequest(({ days, id }) => ({ days, id: id + 1 })),
    };
}

/** Comparaisons à vérifier, clips proposés et commentaires signalés. */
function useToCheck() {
    const [matches, setMatches] = useState<MatchRow[] | null>(null);
    const [failed, setFailed] = useState('');
    const [reports, setReports] = useState(0);
    const [posts, setPosts] = useState<PostList | null>(null);
    const [tags, setTags] = useState<TagList | null>(null);
    const loadTags = () => api<TagList>('admin/tags').then(setTags, () => {});
    const loadPosts = () => api<PostList>('admin/posts').then(setPosts, () => {});
    const loadMatches = () => api<{ rows: MatchRow[] }>('admin/matches').then(({ rows }) => setMatches(rows), error => setFailed(errorCode(error)));
    useEffect(() => {
        void loadMatches();
        void loadPosts();
        void loadTags();
        api<{ reports: unknown[] }>('admin/reports').then(data => setReports(data.reports.length), () => {});
    }, []);
    return { matches, failed, reports, posts, tags, loadMatches, loadPosts, loadTags };
}

function Dashboard() {
    // La rubrique est dans l'adresse : recharger la page y revient.
    const [tab, setTab] = useState<Tab>(() => TABS.find(({ id }) => `#${id}` === window.location.hash)?.id ?? 'apercu');
    const { days, stats, at, loading, problem, show, refresh } = useStats();
    const { matches, failed, reports, posts, tags, loadMatches, loadPosts, loadTags } = useToCheck();
    const searches = useEmptySearches(stats);

    const open = (next: Tab) => {
        setTab(next);
        window.history.replaceState(window.history.state, '', `#${next}`);
        window.scrollTo({ top: 0, behavior: 'instant' });
    };

    if (problem === 'recent') {
        return (
            <Card title="Reconnecte-toi pour voir les statistiques.">
                <div className="mt-4"><GoogleButton next="/admin" /></div>
            </Card>
        );
    }

    const toMatch = matches?.filter(({ state }) => state === 'flagged').length ?? 0;
    const toPublish = posts?.waiting.length ?? 0;
    const toTag = tags ? tags.waiting.length + tags.reports.length + tags.parts.waiting.length : 0;
    const toRead = searches?.open.length ?? 0;
    const badges: Partial<Record<Tab, number>> = { clips: toPublish + toTag + toMatch, recherche: toRead, technique: stats ? problemsOf(stats).length : 0 };

    return (
        <>
            <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                <h1 className="text-[32px] leading-tight font-bold tracking-tight md:text-5xl">Statistiques</h1>
                {stats?.active !== undefined && (
                    <p className="inline-flex items-center gap-2 text-sm text-muted-foreground">
                        <span aria-hidden="true" className={`h-2 w-2 rounded-full ${stats.active ? 'bg-emerald-400' : 'bg-white/25'}`} />
                        <span><strong className="tabular-nums text-foreground">{stats.active}</strong> sur le site depuis 30 min</span>
                    </p>
                )}
            </div>

            <div className="sticky top-[68px] z-30 -mx-5 mt-2 flex items-center justify-between gap-4 bg-background/95 px-5 py-2.5 backdrop-blur-md md:-mx-10 md:mt-4 md:px-10">
                <nav aria-label="Rubriques" className="hidden gap-1 lg:flex">
                    {TABS.map(({ id, label }) => (
                        <button key={id} type="button" onClick={() => open(id)} aria-current={id === tab ? 'page' : undefined}
                            className={`inline-flex min-h-9 items-center gap-2 rounded-full px-3.5 text-sm font-medium transition-colors ${id === tab ? 'bg-white text-black' : 'text-muted-foreground hover:text-foreground'}`}>
                            {label}<Badge tab={id} count={badges[id]} />
                        </button>
                    ))}
                </nav>
                <div className={`flex-1 items-center gap-2 lg:flex-none ${tab === 'jours' || tab === 'clips' ? 'hidden' : 'flex'}`}>
                    <div className="flex-1 lg:w-96"><Segments label="Période" choices={PERIODS} value={days} onChange={show} /></div>
                    <button type="button" onClick={refresh} disabled={loading} aria-label="Actualiser" title={at ? `Lu le ${moment.format(new Date(at))}` : 'Actualiser'}
                        className="btn-smooth flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border bg-surface-muted text-foreground hover:border-white/30 md:h-9 md:w-9 touch-manipulation">
                        <RotateCw size={17} aria-hidden="true" className={loading ? 'animate-spin motion-reduce:animate-none' : ''} />
                    </button>
                </div>
            </div>

            {problem && (
                <div role="alert" className="mt-2 flex items-center justify-between gap-3 rounded-2xl border border-rose-400/40 bg-rose-500/10 p-4 text-sm">
                    <span>Impossible de charger les statistiques ({problem}).</span>
                    <button type="button" onClick={refresh} className={button}>Réessayer</button>
                </div>
            )}
            {!stats && !problem && <Waiting />}
            {stats && (
                <div aria-busy={loading} className={`mt-2 space-y-3 transition-opacity md:space-y-4 ${loading ? 'opacity-60' : ''}`}>
                    <p className="text-sm text-muted-foreground empty:hidden">{tab === 'jours' ? 'Les 7 derniers jours, de minuit à minuit à Paris.' : tab !== 'clips' && periodText(stats, days)}</p>
                    {tab === 'jours' && <AdminDaily />}
                    {!stats.configured && (
                        <Card hint="Les statistiques de visite ne sont pas encore lisibles : il manque le jeton Cloudflare CF_ANALYTICS_TOKEN. Seuls les comptes, commentaires et favoris s'affichent." />
                    )}
                    {tab === 'apercu' && <Overview stats={stats} days={days} open={open} todo={[
                        { key: 'posts', text: plural(toPublish, 'clip à valider', 'clips à valider'), count: toPublish, go: () => open('clips') },
                        { key: 'tags', text: plural(toTag, 'tag ou passage à valider', 'tags et passages à valider'), count: toTag, go: () => open('clips') },
                        { key: 'matches', text: plural(toMatch, 'clip signalé', 'clips signalés'), count: toMatch, go: () => open('clips') },
                        { key: 'empty', text: plural(toRead, 'recherche sans résultat', 'recherches sans résultat'), count: toRead, go: () => open('recherche') },
                        { key: 'reports', text: plural(reports, 'commentaire signalé', 'commentaires signalés'), count: reports, href: '/account' },
                    ]} />}
                    {tab === 'visiteurs' && <Visitors stats={stats} days={days} />}
                    {tab === 'contenu' && <Content stats={stats} />}
                    {tab === 'clips' && (
                        <>
                            <AdminTags list={tags} onDone={loadTags} />
                            <AdminPosts list={posts} onDone={loadPosts} />
                            <Section title="Comparaisons" hint="Toutes celles qui ont servi. Les personnes et les réponses sont comptées sur 30 jours au plus, sans tes ouvertures.">
                                <AdminMatches rows={matches} failed={failed} onDone={loadMatches} />
                            </Section>
                            <AdminRemoved />
                        </>
                    )}
                    {tab === 'recherche' && <Searches stats={stats} empty={<AdminEmpty searches={searches} />} />}
                    {tab === 'technique' && <AdminTech stats={stats} />}
                </div>
            )}

            {/* Sur téléphone, les rubriques sont sous le pouce. */}
            <nav aria-label="Rubriques" data-bottom-bar className="fixed inset-x-0 bottom-0 z-40 border-t border-white/[0.08] bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden">
                <div className="mx-auto flex max-w-lg px-1">
                    {TABS.map(({ id, label, icon: Icon }) => (
                        <button key={id} type="button" onClick={() => open(id)} aria-current={id === tab ? 'page' : undefined}
                            className={`flex h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 text-[10px] font-medium touch-manipulation ${id === tab ? 'text-foreground' : 'text-muted-foreground'}`}>
                            <span className="relative">
                                <Icon size={21} strokeWidth={id === tab ? 2.4 : 1.8} aria-hidden="true" />
                                <span className="absolute -top-1.5 left-3.5 flex"><Badge tab={id} count={badges[id]} /></span>
                            </span>
                            {label}
                        </button>
                    ))}
                </div>
            </nav>
        </>
    );
}

/** Ce qui attend dans une rubrique. Rouge seulement pour une vraie panne. */
function Badge({ tab, count }: { tab: Tab; count: number | undefined }) {
    if (!count) return null;
    return <span className={`inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] leading-none font-bold tabular-nums text-white ${tab === 'technique' ? 'bg-rose-600' : 'bg-[#4a4a58]'}`}>{count > 99 ? '99+' : count}</span>;
}

function Waiting() {
    const block = "animate-pulse rounded-2xl bg-card motion-reduce:animate-none";
    return (
        <div role="status" className="mt-2 space-y-3 md:space-y-4">
            <span className="sr-only">Chargement…</span>
            <div className={`${block} h-[74px]`} />
            <Tiles>{[0, 1, 2, 3].map(i => <div key={i} className={`${block} h-[108px]`} />)}</Tiles>
            <div className={`${block} h-64`} />
        </div>
    );
}

interface Todo { key: string; text: string; count: number; go?: () => void; href?: string }

/** Les mêmes quatre chiffres en haut de l'aperçu et des visiteurs. */
function MainTiles({ stats, days, open }: { stats: Stats; days: Days; open?: (tab: Tab) => void }) {
    const t = stats.totals, v = stats.visits, b = stats.before;
    const versus = (now: number | null | undefined, before: number | null | undefined, show?: Versus['show']): Versus | undefined =>
        typeof now === 'number' && typeof before === 'number' ? { now, before, when: beforeOf(days).when, ...(show && { show }) } : undefined;
    const go = (tab: Tab) => open && (() => open(tab));
    return (
        <Tiles>
            <Tile label="Visiteurs" value={fmt(t.visitors)} note={stats.hourly ? 'Personnes différentes, sans toi' : 'Comptés chaque jour, puis additionnés'} versus={versus(t.visitors, b?.visitors)} onOpen={go('visiteurs')} />
            <Tile label="Pages vues" value={fmt(t.views)} note={v?.total ? `${v.averagePages.toLocaleString('fr-FR')} par visite en moyenne` : undefined} versus={versus(t.views, b?.views)} onOpen={go('contenu')} />
            <Tile label="Durée d'une visite" value={duration(v?.medianSeconds ?? null)} note="La moitié reste plus longtemps" versus={versus(v?.medianSeconds, b?.visits?.medianSeconds, duration)} onOpen={go('visiteurs')} />
            <Tile label="Recherches" value={fmt(v?.searches.total ?? 0)} note={v?.searches.total ? `${share(v.searches.opened, v.searches.total)} mènent à un clip` : undefined} versus={versus(v?.searches.total, b?.visits?.searches.total)} onOpen={go('recherche')} />
        </Tiles>
    );
}

const sourceRows = (stats: Stats): RankRow[] => stats.referrers.map(row => ({ key: row.host, label: SOURCES[row.host] ?? row.host, value: row.count }));
const searchRows = (stats: Stats): RankRow[] => stats.searches.map(row => ({ key: row.query, label: words(row.query), value: row.people ?? row.count, ...(row.people && { note: plural(row.count, 'page vue', 'pages vues') }) }));

function Overview({ stats, days, open, todo }: { stats: Stats; days: Days; open: (tab: Tab) => void; todo: Todo[] }) {
    const waiting = todo.filter(({ count }) => count > 0);
    const row = "flex min-h-12 w-full items-center justify-between gap-3 text-left text-sm font-medium text-foreground touch-manipulation";
    const arrow = <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-muted-foreground" />;
    return (
        <>
            <AdminHealth stats={stats} onOpen={() => open('technique')} />
            <MainTiles stats={stats} days={days} open={open} />
            <VisitorChart stats={stats} days={days} />
            <TwoColumns>
                {stats.visits && stats.visits.total > 0 && <VisitGroups visits={stats.visits} />}
                <Ranking title="D'où ils viennent" hint="Nombre d'arrivées sur le site" rows={sourceRows(stats)} onMore={() => open('visiteurs')} />
                <Ranking title="Ce qu'ils cherchent" hint="Nombre de personnes" empty="Pas encore de recherche." rows={searchRows(stats)} onMore={() => open('recherche')} />
                <Ranking title="Ce qu'ils regardent" hint="Clips, par nombre de personnes" rows={(stats.clips ?? []).map(watched)} onMore={() => open('contenu')} />
                {waiting.length > 0 && (
                    <Card title="À faire">
                        <ul className="-mb-2 mt-1 divide-y divide-border">
                            {waiting.map(({ key, text, go, href }) => (
                                <li key={key}>{href ? <Link href={href} className={row}>{text}{arrow}</Link> : <button type="button" onClick={go} className={row}>{text}{arrow}</button>}</li>
                            ))}
                        </ul>
                    </Card>
                )}
            </TwoColumns>
        </>
    );
}

const VisitorChart = ({ stats, days }: { stats: Stats; days: Days }) =>
    <Chart title={`Visiteurs par ${stats.hourly ? 'heure' : 'jour'}`} data={stats.daily} series={[{ key: 'visitors', label: 'Visiteurs', color: HUMAN }]}
        ghost={stats.before ? { values: stats.before.slots, label: beforeOf(days).short } : undefined} />;

function Rising({ stats }: { stats: Stats }) {
    return (
        <Ranking title="Ce qui monte" hint="Personnes en plus par rapport à la période d'avant" empty={stats.rising ? 'Rien ne monte pour l\'instant.' : 'Pas encore de période d\'avant pour comparer.'}
            rows={(stats.rising ?? []).map(row => ({ key: row.name, label: words(row.name), value: row.people - row.before, note: `${plural(row.people, 'personne')}, ${fmt(row.before)} avant` }))} />
    );
}

function Visitors({ stats, days }: { stats: Stats; days: Days }) {
    const visits = stats.visits?.total ? stats.visits : null;
    const t = stats.totals;
    return (
        <>
            <MainTiles stats={stats} days={days} />
            <VisitorChart stats={stats} days={days} />
            {visits && (
                <Section title="Leurs visites">
                    <TwoColumns>
                        <VisitGroups visits={visits} />
                        <VisitDurations visits={visits} />
                        <VisitActions visits={visits} />
                        <Rankings title="Début et fin des visites" hint="Nombre de visites" lists={[{ label: 'Première page', rows: pageRows(visits.landings) }, { label: 'Dernière page', rows: pageRows(visits.endings) }]} />
                    </TwoColumns>
                </Section>
            )}
            <Section title="Qui ils sont">
                <TwoColumns>
                    <Ranking title="D'où ils viennent" hint="Nombre d'arrivées sur le site" rows={sourceRows(stats)} />
                    <Rankings title="Où ils habitent" hint="Pages vues" lists={[
                        { label: 'Pays', rows: stats.countries.map(row => ({ key: row.country, label: country(row.country), value: row.count })) },
                        { label: 'Villes', rows: stats.cities.map(row => ({ key: `${row.city}|${row.country}`, label: row.city, value: row.count, ...(row.country && { note: country(row.country) }) })) },
                        { label: 'Langues', rows: shareRows(stats.languages).map(row => ({ ...row, label: languages.of(row.key) ?? row.key })) },
                    ]} />
                    <Rankings title="Leur matériel" hint="Pages vues" lists={[
                        { label: 'Appareils', rows: stats.devices.map(row => ({ key: row.device, label: DEVICES[row.device] ?? row.device, value: row.count })) },
                        { label: 'Navigateurs', rows: shareRows(stats.browsers) },
                        { label: 'Systèmes', rows: shareRows(stats.systems) },
                    ]} />
                    <Card title="Comptes et messages">
                        <Facts rows={[['Comptes créés', `${fmt(t.accounts)} (${fmt(t.totalAccounts)} en tout)`], ['Commentaires', fmt(t.comments)], ['Favoris ajoutés', `${fmt(t.favorites)} (${fmt(t.totalFavorites)} gardés sur les comptes)`], ...(stats.collections ? [['Collections sur les comptes', `${fmt(stats.collections.total)}, dont ${fmt(stats.collections.open)} publiques`] as const] : []), ['Messages de contact', fmt(t.contacts)]]} />
                    </Card>
                    <Card title="Derniers comptes créés">
                        {!stats.members.length && <Nothing>Aucun compte.</Nothing>}
                        <ul className="mt-3 divide-y divide-border text-sm empty:hidden">
                            {stats.members.map(row => (
                                <li key={`${row.name}${row.createdAt}`} className="flex justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                                    <span className={`min-w-0 truncate ${row.name ? 'text-foreground' : 'text-muted-foreground'}`}>{row.name ?? 'Pseudo pas encore choisi'}</span>
                                    <span className="shrink-0 tabular-nums text-muted-foreground">{moment.format(new Date(row.createdAt * 1000))}</span>
                                </li>
                            ))}
                        </ul>
                    </Card>
                </TwoColumns>
            </Section>
        </>
    );
}

/** Le comparateur : de la page où il est proposé jusqu'à son ouverture. */
function Comparator({ stats: { comparisons: c } }: { stats: Stats }) {
    if (!c) return null;
    return (
        <Card title="Le comparateur" hint="Il met l'animation finie et ses dessins côte à côte. Il n'est proposé que sur les clips qui ont plusieurs versions.">
            <Facts rows={[
                ['Ouvert en tout', fmt(c.clip + c.link)],
                ['Depuis l\'accueil ou Updates', fmt(c.link)],
                ['Depuis la page d\'un clip', fmt(c.clip)],
                ['Pages de clip vues où il était proposé', fmt(c.offered)],
            ]} />
        </Card>
    );
}

const TOUCHED: Record<string, string> = { play: 'Play all', compare: 'Compare', more: '650 more like this', clip: 'La page du clip', player: 'La vidéo' };

/** « How the Dandadan opening was drawn », sur l'accueil. */
function Showcase({ stats: { showcase: s } }: { stats: Stats }) {
    if (!s) return null;
    return (
        <Card title="Dandadan, sur l'accueil" hint="Le bloc « How the Dandadan opening was drawn ». Des personnes, pas des clics : chacune compte une fois par jour. Compté depuis le 29 décembre 2026.">
            <Facts rows={[
                ['L\'ont eu à l\'écran', fmt(s.seen)],
                ['Ont cliqué dessus', `${fmt(s.touched)}${s.seen ? ` (${Math.round(s.touched / s.seen * 100)} %)` : ''}`],
                ...s.on.map(({ name, count }): [string, string] => [TOUCHED[name] ?? `Étape ${name}`, fmt(count)]),
            ]} />
        </Card>
    );
}

const FEED_ACTIONS = { like: 'Ont liké', favorite: 'Ont mis en favori', comments: 'Ont ouvert les commentaires', study: 'Ont ouvert les dessins et l\'image par image', share: 'Ont partagé' };

/** For you : jusqu'où les gens font défiler, et ce qu'ils y font. */
function ForYou({ stats: { feed: f } }: { stats: Stats }) {
    if (!f) return null;
    const part = (people: number) => `${fmt(people)}${f.people ? ` (${Math.round(people / f.people * 100)} %)` : ''}`;
    const rows = f.depths.map(({ under, people }, i) => {
        const from = f.depths[i - 1]?.under ?? 1;
        return { key: String(under), label: under === null ? `${from} clips ou plus` : under - from === 1 ? `${from} clip` : `De ${from} à ${under - 1} clips`, value: people };
    });
    return (
        <>
            <Card title="For you" hint="Des personnes, pas des clics : chacune compte une fois par jour. Sans toi. Compté depuis le 1er janvier 2027.">
                <Facts rows={[
                    ['Ont regardé For you', fmt(f.people)],
                    ['Ont fait défiler 3 clips ou plus', part(f.scrolled)],
                    ['Clips par personne, en général', fmt(f.median)],
                    ['Clips défilés en tout', fmt(f.clips)],
                    ...Object.entries(FEED_ACTIONS).map(([key, label]): [string, string] => [label, part(f.actions[key]?.people ?? 0)]),
                ]} />
            </Card>
            <Ranking title="Où ils s'arrêtent dans For you" hint="Nombre de personnes, selon les clips défilés avant de partir" empty="Personne pour l'instant." rows={f.people ? rows : []} />
        </>
    );
}

function Likes({ stats: { likes } }: { stats: Stats }) {
    if (!likes) return null;
    return (
        <>
            <Card title="Les likes" hint="Donnés pendant la période et toujours là. Les tiens ne comptent pas si tu es connecté.">
                <Facts rows={[
                    ['Likes', fmt(likes.given)],
                    ['Avec un compte', fmt(likes.members)],
                    ['Sans compte', fmt(likes.given - likes.members)],
                    ['Depuis le début', fmt(likes.total)],
                ]} />
            </Card>
            <Ranking title="Clips les plus aimés" hint="Nombre de likes" empty="Pas encore de like." rows={likes.clips.map(({ id, title, count }) => ({ key: String(id), href: `/clips/${id}`, label: title || `Clip ${id}`, value: count }))} />
        </>
    );
}

function Content({ stats }: { stats: Stats }) {
    return (
        <TwoColumns>
            <Ranking title="Clips les plus vus" hint="Nombre de personnes" rows={(stats.clips ?? []).map(watched)} />
            <Ranking title="Pages les plus vues" hint="Nombre de personnes" rows={stats.pages.map(watched)} />
            <ForYou stats={stats} />
            <Likes stats={stats} />
            <Comparator stats={stats} />
            <Showcase stats={stats} />
            {stats.visits && <PlaceTimes visits={stats.visits} />}
            <Rising stats={stats} />
        </TwoColumns>
    );
}

function Searches({ stats, empty }: { stats: Stats; empty: ReactNode }) {
    const t = stats.totals;
    const found = stats.visits?.searches;
    return (
        <>
            <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-3">
                {found && <Tile label="Recherches" value={fmt(found.total)} note="Parcourir plusieurs pages compte une fois" />}
                {found && <Tile label="Mènent à un clip" value={share(found.opened, found.total)} note={`${fmt(found.opened)} fois, un clip a été ouvert ensuite`} />}
                <Tile label="Sans résultat" value={fmt(t.emptySearches)} note="Fois où la page est restée vide" />
            </div>
            <TwoColumns>
                {empty}
                <Ranking title="Les plus faites" hint="Nombre de personnes" empty="Pas encore de recherche."
                    rows={searchRows(stats)} />
                <Ranking title="Ce qu'ils tapent, et où ça mène" empty="Pas encore de texte noté." rows={queryRows(stats.typed)} />
                <Ranking title="Suivies d'aucun clip" hint="Il y avait peut-être des résultats, mais personne n'en a ouvert." empty="Aucune." rows={queryRows(found?.ignored)} />
                <Rising stats={stats} />
            </TwoColumns>
        </>
    );
}
