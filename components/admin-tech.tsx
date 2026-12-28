"use client";

import { ChevronRight, CircleAlert, CircleCheck, CircleHelp } from "lucide-react";
import { Card, Chart, fmt, Fold, HUMAN, moment, Nothing, plural, Ranking, ROBOT, Section, share, slotLabel, TwoColumns } from "@/components/admin-ui";
import type { Robot, Stats } from "@/server/analytics";

/** Nom lisible des résultats Cloudflare. */
const OUTCOMES: Record<string, { label: string; normal: boolean }> = {
    success: { label: 'Réussies', normal: true },
    clientDisconnected: { label: 'Abandonnées par le visiteur (normal)', normal: true },
    responseStreamDisconnected: { label: 'Réponse interrompue par le visiteur (normal)', normal: true },
    exceededResources: { label: 'Coupées : calcul ou mémoire dépassé', normal: false },
    exceededCpu: { label: 'Coupées : calcul dépassé', normal: false },
    scriptThrewException: { label: 'Plantage du code', normal: false },
    internal: { label: 'Erreur interne Cloudflare', normal: false },
    loadShed: { label: 'Refusées : Cloudflare surchargé', normal: false },
};

/** Ce que veut dire une raison technique, du plus précis au plus général. */
const REASONS: [RegExp, string][] = [
    [/too many requests/i, 'Trop d\'images à fabriquer en même temps : Cloudflare en a refusé. Refait à la visite suivante.'],
    [/daily limit/i, 'Plafond d\'images du jour atteint (réglage FRAME_DAILY_LIMIT).'],
    [/blank image/i, 'La vidéo commence par un écran noir ou uni : aucune image utile.'],
    [/no usable frame/i, 'Aucune image obtenue, raison précise pas encore notée à ce moment-là.'],
    [/video unreadable/i, 'Sakugabooru n\'a pas donné la vidéo.'],
    [/video too heavy/i, 'Vidéo trop lourde à lire pour en tirer une image.'],
    [/invalid input media/i, 'Cloudflare n\'a pas réussi à lire le début de cette vidéo.'],
    [/damaged router state \(browser/i, 'Navigation abîmée, envoyée par un navigateur : à regarder de près. La page a été envoyée quand même.'],
    [/damaged router state/i, 'Navigation abîmée, envoyée par un programme et pas un navigateur. La page a été envoyée quand même.'],
    [/router state header/i, 'Navigation envoyée avec une information abîmée : peut-être un robot qui imite un navigateur.'],
    [/extraction refused/i, 'Cloudflare n\'a pas réussi à lire cette vidéo.'],
    [/moment not found/i, 'Instant demandé introuvable dans la vidéo.'],
    [/aborted|timed? ?out/i, 'Sakugabooru a mis trop de temps à répondre (plus de 8 secondes).'],
    [/known robots/i, 'Trop de pages nouvelles en une minute pour les robots connus (IA, Meta…) : ils ont leur propre limite et reviendront plus tard.'],
    [/waiting page/i, 'Trop de pages nouvelles en une minute, sur tout le site : un visiteur sans le cookie d\'un vrai navigateur a dû patienter.'],
    [/Sakugabooru .*\(paused\)/i, 'Pause : Sakugabooru venait de répondre par plusieurs erreurs de suite, le site ne lui a rien demandé.'],
    [/Sakugabooru .*HTTP 429/i, 'Sakugabooru nous limite : trop de demandes.'],
    [/Sakugabooru .*HTTP/i, 'Sakugabooru a répondu par une erreur, même après plusieurs essais.'],
    [/JSON/i, 'Réponse de Sakugabooru illisible ou coupée.'],
];
const explain = (note: string) => REASONS.find(([pattern]) => pattern.test(note))?.[1] ?? (note || 'Raison inconnue.');
/** Mise en ligne qui a commencé à noter la raison des erreurs. */
const REASONS_SINCE = '2026-12-18T08:45:00Z';

/** Vidéo d'origine d'une miniature en échec. */
const videoOf = (path: string) => {
    const file = path.match(/^\/api\/frame\/([a-f0-9]{32}\.mp4)$/i)?.[1];
    return file && `https://www.sakugabooru.com/data/${file}`;
};

type ErrorRow = Stats['errors'][number];
type NoteRow = Stats['notes'][number];
/** En dessous, quelques requêtes coupées ne sont pas un problème. */
const MIN_CUTS = 5;

/** Ce qui ne va pas en ce moment. */
export function problemsOf(stats: Stats) {
    return [
        ...stats.errors.filter(row => row.recent > 0).map(row => ({ key: `${row.status}${row.path}${row.note}`, text: `${plural(row.recent, 'erreur')} ${row.status} sur ${row.path}`, reason: explain(row.note) })),
        ...(stats.outcomes ?? []).filter(row => OUTCOMES[row.status]?.normal === false && row.recent >= MIN_CUTS)
            .map(row => ({ key: row.status, text: `${OUTCOMES[row.status]?.label ?? row.status} : ${fmt(row.recent)}`, reason: 'Vu par Cloudflare, visiteurs et robots confondus.' })),
    ];
}

/** L'état du site en une phrase ; le détail des problèmes dessous, s'il y en a. */
export function AdminHealth({ stats, onOpen }: { stats: Stats; onOpen?: () => void }) {
    const problems = problemsOf(stats);
    const errors = stats.totals.humanErrors;
    const unknown = !stats.configured || stats.outcomes === null || stats.problems.length > 0;
    const [Icon, color] = problems.length ? [CircleAlert, 'text-rose-400'] as const : unknown ? [CircleHelp, 'text-muted-foreground'] as const : [CircleCheck, 'text-emerald-400'] as const;
    const text = problems.length ? `${plural(problems.length, 'problème')} en ce moment` : unknown ? 'Une partie des chiffres manque'
        : errors ? `${plural(errors, 'erreur')} chez les visiteurs sur cette période, rien en ce moment.` : 'Le site marche, aucun visiteur n\'a eu d\'erreur.';
    const content = (
        <span className="flex items-start gap-3">
            <Icon size={20} aria-hidden="true" className={`shrink-0 ${color}`} />
            <span className="min-w-0 flex-1">
                <span className={`block text-sm text-foreground ${problems.length ? 'font-bold' : 'font-medium'}`}>{text}</span>
                {problems.slice(0, 8).map(item => (
                    <span key={item.key} className="mt-3 block text-sm [overflow-wrap:anywhere]"><span className="font-medium text-foreground">{item.text}</span><span className="block text-muted-foreground">{item.reason}</span></span>
                ))}
            </span>
            {onOpen && <ChevronRight size={18} aria-hidden="true" className="shrink-0 text-muted-foreground" />}
        </span>
    );
    const look = `block w-full rounded-2xl border px-4 py-3 text-left ${problems.length ? 'border-rose-400/40 bg-rose-500/10' : 'border-border bg-card'}`;
    return onOpen ? <button type="button" onClick={onOpen} className={`${look} btn-smooth touch-manipulation`}>{content}</button> : <section className={look}>{content}</section>;
}

function Errors({ rows }: { rows: ErrorRow[] }) {
    return (
        <ul className="mt-3 divide-y divide-border text-sm">
            {rows.map(row => (
                <li key={`${row.status}${row.path}${row.note}`} className="py-3 first:pt-0 last:pb-0">
                    <p className="flex items-start gap-2">
                        <span className={`shrink-0 rounded-md px-1.5 py-0.5 text-xs font-bold tabular-nums ${row.recent ? 'bg-rose-500/15 text-rose-400' : 'bg-white/[0.07] text-muted-foreground'}`}>{row.status}</span>
                        <span className="min-w-0 text-foreground [overflow-wrap:anywhere]">{row.path}</span>
                    </p>
                    <p className="mt-1 text-muted-foreground">{row.note ? explain(row.note) : row.last < REASONS_SINCE ? 'Pas notée : erreur d\'avant la correction' : 'Raison inconnue.'}</p>
                    {row.note && explain(row.note) !== row.note && <code className="mt-1 block text-xs text-muted-foreground [overflow-wrap:anywhere]">{row.note}</code>}
                    <p className="mt-1 text-xs text-muted-foreground">{fmt(row.humans)} chez les humains, {fmt(row.bots)} chez les robots · dernière fois {moment.format(new Date(row.last))}</p>
                </li>
            ))}
        </ul>
    );
}

function Notes({ rows }: { rows: NoteRow[] }) {
    return (
        <ul className="mt-3 divide-y divide-border text-sm">
            {rows.map(row => (
                <li key={row.note} className="py-3 first:pt-0 last:pb-0">
                    <p className="flex justify-between gap-3"><span className="text-foreground">{explain(row.note)}</span><span className="shrink-0 font-semibold tabular-nums">{fmt(row.humans + row.bots)}</span></p>
                    <p className="mt-1 text-xs text-muted-foreground [overflow-wrap:anywhere]">
                        Dont {fmt(row.humans)} chez les humains · dernière fois {moment.format(new Date(row.last))}{row.path && !row.path.startsWith('/api/') && ` · ${row.path}`}
                    </p>
                    {videoOf(row.path) && <a href={videoOf(row.path)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-foreground underline md:min-h-8">Voir la vidéo</a>}
                </li>
            ))}
        </ul>
    );
}

const MAKERS: Record<string, string> = { '': 'Visiteurs', internal: 'Préparées par une page, pour un visiteur' };

/** « 3 000 pages (1 200 différentes), 400 images dont 300 en petit. Environ 1 300 par heure, depuis 14 h. » */
function habits(row: Robot, unit: string): string {
    if (!row.first || !row.last || !row.active) return '';
    const images = row.images ? `, ${plural(row.images, 'image')}${row.small ? ` dont ${fmt(row.small)} en petit` : ''}` : '';
    const seen = row.first === row.last ? slotLabel(row.first) : `de ${slotLabel(row.first)} à ${slotLabel(row.last)}`;
    return `${plural(row.pages ?? 0, 'page')} (${fmt(row.distinct ?? 0)} différentes)${images}${row.refused ? `, ${plural(row.refused, 'refus', 'refus')}` : ''}. Environ ${fmt(row.count / row.active)} par ${unit}, vu ${seen}.`;
}

function budgetText({ budget = [] }: Stats): string {
    const [today, before] = budget;
    if (!today) return 'Aucune extraction comptée.';
    const last = today.day === new Date().toISOString().slice(0, 10) ? 'Aujourd\'hui' : `Le ${slotLabel(today.day)}`;
    return `${last} : ${fmt(today.used)} sur ${fmt(today.limit)}${before ? `. Le ${slotLabel(before.day)} : ${fmt(before.used)}` : ''}. Un extrait vidéo en compte 8. Le compteur repart de zéro à minuit, temps universel.`;
}

/** Erreurs, incidents, robots : ce qui ne parle pas des visiteurs. */
export function AdminTech({ stats }: { stats: Stats }) {
    const t = stats.totals;
    const unit = stats.hourly ? 'heure' : 'jour';
    const errors = stats.errors.filter(row => row.recent), oldErrors = stats.errors.filter(row => !row.recent);
    const notes = stats.notes.filter(row => row.recent), oldNotes = stats.notes.filter(row => !row.recent);
    return (
        <>
            <AdminHealth stats={stats} />
            {stats.problems.length > 0 && (
                <Card title="Données illisibles"><ul className="mt-2 space-y-1 text-sm text-muted-foreground [overflow-wrap:anywhere]">{stats.problems.map(item => <li key={item}>{item}</li>)}</ul></Card>
            )}
            <Section title="Erreurs" hint={stats.deployedAt ? `« Ancienne » : pas revue depuis la mise à jour du site, le ${moment.format(new Date(stats.deployedAt))}, ou depuis 6 heures.` : ''}>
                <TwoColumns>
                    <Card title="Erreurs du serveur" hint={`${fmt(t.humanErrors)} chez les humains, ${fmt(t.botErrors)} chez les robots`}>
                        {errors.length ? <Errors rows={errors} /> : <Nothing>Aucune erreur en cours.</Nothing>}
                        {oldErrors.length > 0 && <Fold title={`Anciennes (${oldErrors.length})`}><Errors rows={oldErrors} /></Fold>}
                    </Card>
                    <Card title="Petits incidents" hint="Sans gravité : la page marche, et une miniature ratée garde l'image de Sakugabooru.">
                        {notes.length ? <Notes rows={notes} /> : <Nothing>Rien en ce moment.</Nothing>}
                        {oldNotes.length > 0 && <Fold title={`Anciens (${oldNotes.length})`}><Notes rows={oldNotes} /></Fold>}
                    </Card>
                    <Chart title={`Erreurs par ${unit}`} data={stats.daily} series={[{ key: 'humanErrors', label: 'Humains', color: HUMAN }, { key: 'botErrors', label: 'Robots', color: ROBOT }]} />
                </TwoColumns>
            </Section>
            <Section title="Robots et miniatures" hint={`Les robots font ${share(t.botRequests, t.humanRequests + t.botRequests)} des ${fmt(t.humanRequests + t.botRequests)} requêtes. Une page ouverte en fait plusieurs.`}>
                <TwoColumns>
                    <Chart title={`Requêtes par ${unit}`} data={stats.daily} series={[{ key: 'humans', label: 'Humains', color: HUMAN }, { key: 'bots', label: 'Robots', color: ROBOT }]} />
                    <Ranking title="Miniatures fabriquées, par demandeur" hint={budgetText(stats)} empty="Rien de noté sur cette période."
                        rows={(stats.made ?? []).map(row => ({ key: row.name, label: MAKERS[row.name] ?? row.name, value: row.count }))} />
                    <Ranking title="Robots les plus actifs" hint="Nombre de requêtes" empty="Aucun robot." rows={stats.bots.map(row => ({ key: row.name, label: row.name, value: row.count, note: habits(row, unit) }))} />
                    <Ranking title="Robots cachés ?" hint="Requêtes sans robot annoncé, par réseau. Un opérateur comme Orange ou Comcast, ce sont des gens ; un hébergeur comme Amazon ou Google Cloud, souvent un robot."
                        rows={(stats.networks ?? []).map(row => ({ key: row.name, label: row.name, value: row.count }))} />
                </TwoColumns>
            </Section>
            <Section title="Vu par Cloudflare" hint="Y compris ce que le site ne voit pas lui-même : requêtes coupées, plantages.">
                <TwoColumns>
                    <Card title="Ce que sont devenues les requêtes">
                        {stats.outcomes === null && <Nothing>Indisponible.</Nothing>}
                        <ul className="mt-3 divide-y divide-border text-sm">
                            {stats.outcomes?.map(row => {
                                const known = OUTCOMES[row.status];
                                const abnormal = known?.normal === false;
                                return (
                                    <li key={row.status} className="flex justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                                        <span className={!abnormal ? 'text-foreground' : row.recent >= MIN_CUTS ? 'text-rose-400' : 'text-muted-foreground'}>{known?.label ?? row.status}{abnormal && row.recent < MIN_CUTS && ' · ancien'}</span>
                                        <span className="shrink-0 font-semibold tabular-nums">{fmt(row.requests)}</span>
                                    </li>
                                );
                            })}
                        </ul>
                    </Card>
                    <Chart title={`Requêtes coupées par ${unit}`} data={stats.daily} series={[{ key: 'cut', label: 'Coupées', color: HUMAN }]} />
                </TwoColumns>
            </Section>
        </>
    );
}
