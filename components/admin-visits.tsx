"use client";

import { Card, duration, Facts, fmt, HUMAN, Nothing, plural, Ranking, share } from "@/components/admin-ui";
import type { VisitStats } from "@/server/visits";

const ACTIONS: Record<string, string> = { compare: 'Ont ouvert le comparateur', favorite: 'Ont mis un favori', share: 'Ont partagé un clip', download: 'Ont téléchargé un clip' };

/** Les visites en trois groupes, avec la règle écrite à côté : un pourcentage seul ne se comprend pas. */
export function VisitGroups({ visits: v }: { visits: VisitStats }) {
    const groups = [
        { label: 'Ont accroché', rule: 'Au moins 3 clips ouverts, ou une action : favori, partage, téléchargement, comparateur', count: v.interested, color: HUMAN },
        { label: 'Ont jeté un œil', rule: 'Moins de 3 clips ouverts, et aucune action', count: v.total - v.interested - v.left, color: '#7d8494' },
        { label: 'Sont repartis aussitôt', rule: 'Une seule page, moins de 15 secondes', count: v.left, color: '#3f4450' },
    ];
    return (
        <Card title="Est-ce qu'ils accrochent ?" hint={`Sur ${plural(v.total, 'visite')}. On ne peut pas savoir s'ils aiment, seulement ce qu'ils font. Le temps passé ne compte pas : on peut rester longtemps sans rien trouver.`}>
            <div aria-hidden="true" className="mt-4 flex h-3 gap-0.5 overflow-hidden rounded-full">
                {groups.map(({ label, count, color }) => count > 0 && <span key={label} style={{ flexGrow: count, background: color }} />)}
            </div>
            <ul className="mt-3 divide-y divide-border text-sm">
                {groups.map(({ label, rule, count, color }) => (
                    <li key={label} className="flex items-start gap-3 py-2.5 last:pb-0">
                        <span aria-hidden="true" className="mt-1 h-3 w-3 shrink-0 rounded-sm" style={{ background: color }} />
                        <span className="min-w-0 flex-1"><span className="block text-foreground">{label}</span><span className="block text-xs text-muted-foreground">{rule}</span></span>
                        <span className="shrink-0 text-right tabular-nums"><strong className="block">{share(count, v.total)}</strong><span className="block text-xs text-muted-foreground">{fmt(count)}</span></span>
                    </li>
                ))}
            </ul>
        </Card>
    );
}

const limit = (seconds: number) => seconds < 60 ? `${seconds} s` : `${seconds / 60} min`;

/** Les durées par tranches. Ni la plus courte ni la plus longue : ce serait montrer la visite d'une personne. */
export function VisitDurations({ visits: v }: { visits: VisitStats }) {
    if (!v.durations) return null;
    const rows = v.durations.map(({ under, visits }, i) => {
        const from = v.durations![i - 1]?.under ?? 0;
        return { key: String(under), label: under === null ? `Plus de ${limit(from)}` : from ? `De ${limit(from)} à ${limit(under)}` : `Moins de ${limit(under)}`, value: visits };
    });
    return <Ranking title="Combien de temps ils restent" hint={`La moitié des visites dure plus de ${duration(v.medianSeconds)}.${v.longSeconds ? ` Une sur dix dépasse ${duration(v.longSeconds)}.` : ''}`} rows={rows} />;
}

const among = (all: number, part: number, text: string) => all ? `${fmt(all)}, dont ${fmt(part)} ${text}` : '0';

/** Ce que les visiteurs font d'autre que regarder, et ce qui les fait partir. */
export function VisitActions({ visits: v }: { visits: VisitStats }) {
    return (
        <Card title="Ce qu'ils font" hint={`Nombre de visites, sur ${fmt(v.total)}.`}>
            <Facts rows={[
                ...v.actions.map(action => [ACTIONS[action.kind] ?? action.kind, fmt(action.visits)] as const),
                ['Ont eu une recherche vide', among(v.empty.visits, v.empty.left, 'partis après')],
                ['Ont eu une erreur', among(v.errors.visits, v.errors.left, 'partis après')],
                ['Arrivés par l\'accueil', among(v.home.arrivals, v.home.onlyHome, 'sans rien ouvrir')],
            ]} />
        </Card>
    );
}

export function PlaceTimes({ visits: v }: { visits: VisitStats }) {
    return (
        <Card title="Temps passé par genre de page" hint="La moitié des gens y reste plus longtemps.">
            {!v.places.length && <Nothing>Pas encore de données.</Nothing>}
            <ul className="mt-3 divide-y divide-border text-sm">
                {v.places.map(row => (
                    <li key={row.place} className="flex items-center justify-between gap-3 py-2.5 last:pb-0">
                        <span className="min-w-0">
                            <span className="block text-foreground">{row.place}</span>
                            <span className="block text-xs text-muted-foreground">Vue {fmt(row.views)} fois, dernière page de {plural(row.exits, 'visite')}</span>
                        </span>
                        <span className="shrink-0 font-semibold tabular-nums">{duration(row.medianSeconds)}</span>
                    </li>
                ))}
            </ul>
        </Card>
    );
}
