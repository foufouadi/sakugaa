"use client";

import { useState } from "react";
import { button, Card, moment, Nothing, plural } from "@/components/admin-ui";
import { api, errorCode } from "@/lib/account";
import type { MatchOverview, MatchToCheck, MatchUse } from "@/server/matches";

const compareHref = (leftId: number, rightId: number) => `/clips/${leftId}?compare=1&with=${rightId}`;

/** Les deux vidéos d'une comparaison, d'après leurs fichiers : l'animation, puis les dessins. */
function Images({ pair }: { pair: string }) {
    return (
        <span className="flex gap-2">
            {pair.split('-').map((file, i) => (
                <img key={i} src={`/api/proxy/preview/${file}.jpg`} alt={i ? 'Dessins' : 'Animation'} width={300} height={169} loading="lazy" className="aspect-video min-w-0 flex-1 rounded-lg bg-white/5 object-cover" />
            ))}
        </span>
    );
}

const STATES: Record<MatchUse['state'], string> = {
    verified: 'Vérifié par toi',
    confirmed: 'Confirmé par deux personnes',
    once: 'Calculé par une personne, pas encore confirmé',
    split: 'Plusieurs résultats différents',
    none: 'Aucun calage gardé',
};
const FIRST = 6;

/** Toutes les comparaisons ouvertes ou calculées, les plus ouvertes d'abord. */
export function AdminComparisons({ overview }: { overview: MatchOverview | null }) {
    const [open, setOpen] = useState(false);
    if (!overview) return null;
    const rows = open ? overview.all : overview.all.slice(0, FIRST);
    return (
        <Card title="Comparaisons ouvertes" hint="Personnes qui ont ouvert chaque comparaison, sur 30 jours au plus. Compté depuis le 27 décembre, sans toi.">
            {!rows.length && <Nothing>Aucune pour l&apos;instant.</Nothing>}
            <ul className="mt-4 grid grid-cols-1 gap-5 empty:hidden sm:grid-cols-2">
                {rows.map(({ pair, leftId, rightId, people, state }) => {
                    const content = (
                        <>
                            <Images pair={pair} />
                            <span className="mt-2 block text-sm font-semibold text-foreground">{people ? plural(people, 'personne') : 'Pas encore comptée'}</span>
                            <span className="block text-[13px] text-muted-foreground">{STATES[state]}</span>
                        </>
                    );
                    // Les plus anciennes n'ont pas encore de numéro de clip : il arrive à la prochaine ouverture.
                    return <li key={pair}>{leftId && rightId ? <a href={compareHref(leftId, rightId)} target="_blank" className="block hover:opacity-80">{content}</a> : content}</li>;
                })}
            </ul>
            {overview.all.length > FIRST && <button type="button" onClick={() => setOpen(!open)} className={`${button} mt-5`}>{open ? 'Voir moins' : `Voir les ${overview.all.length}`}</button>}
        </Card>
    );
}

/** Comparaisons critiquées par des visiteurs, ou dont une vérification au hasard a trouvé autre chose. */
export function AdminMatches({ overview, failed, onDone }: { overview: MatchOverview | null; failed: string; onDone: (pair: string) => void }) {
    const [problem, setProblem] = useState('');
    const decide = async (row: MatchToCheck, action: 'keep' | 'redo' | 'none' | 'accept', voter?: string) => {
        setProblem('');
        try {
            await api(`admin/matches/${row.pair}/${action}`, 'POST', { clips: [row.leftId, row.rightId], voter });
            onDone(row.pair);
        } catch (error) {
            setProblem(errorCode(error));
        }
    };

    return (
        <Card title="Comparaisons à vérifier" hint={overview ? `Calages gardés : ${overview.accepted}, dont ${overview.verified} ${overview.verified > 1 ? 'vérifiés' : 'vérifié'} par toi. Calculés une fois, à confirmer : ${overview.waiting}.` : undefined}>
            {(problem || failed) && <p role="alert" className="mt-2 text-sm text-rose-400">Ça n&apos;a pas marché ({problem || failed}).</p>}
            {overview && !overview.list.length && <Nothing>Rien à vérifier.</Nothing>}
            <ul className="mt-3 divide-y divide-border text-sm empty:hidden">
                {overview?.list.map(row => {
                    const href = compareHref(row.leftId, row.rightId);
                    const people = overview.all.find(({ pair }) => pair === row.pair)?.people;
                    return (
                        <li key={row.pair} className="py-4 first:pt-0 last:pb-0">
                            <a href={href} target="_blank" aria-label="Ouvrir la comparaison" className="block max-w-sm hover:opacity-80"><Images pair={row.pair} /></a>
                            <p className="mt-2 text-muted-foreground">
                                {[`${row.bad} non, ${row.good} oui`, people && `ouverte par ${plural(people, 'personne')}`, row.doubted && 'un visiteur a trouvé un autre calage', row.verified && 'déjà vérifié', moment.format(new Date(row.last * 1000))].filter(Boolean).join(' · ')}
                            </p>
                            {row.wrong.length > 0 && (
                                <>
                                    <p className="mt-3 text-[13px] text-muted-foreground">Images signalées</p>
                                    <div className="mt-1.5 flex flex-wrap gap-2">
                                        {/* Nouvel onglet : la liste reste ouverte pendant la vérification. */}
                                        {row.wrong.map(({ frame, drawing, time, votes }) => (
                                            <a key={frame} href={`${href}&at=${time}`} target="_blank" title={`Dessin ${drawing}`} className={`${button} tabular-nums`}>
                                                {frame}{votes > 1 && <span className="ml-1.5 text-muted-foreground">{votes} fois</span>}
                                            </a>
                                        ))}
                                    </div>
                                </>
                            )}
                            {row.proposed.map(({ voter, fixes }, index) => (
                                <div key={voter} className="mt-3">
                                    <p className="text-[13px] text-muted-foreground">Correction {index + 1} : {fixes.map(({ frame, drawing, none, pose }) => (none ? `pas de dessin pour le plan de l'image ${frame}` : `image ${frame} avec dessin ${drawing}${pose ? ' (elle seule)' : ' et autour'}`)).join(', ')}</p>
                                    <div className="mt-1.5 flex flex-wrap gap-2">
                                        <a href={`${href}&at=${fixes[0]?.time}&fix=${fixes.map(({ time, other, none, pose }) => [time, other, ...(none ? [none.from, none.to] : pose ? [pose.from, pose.to, 1] : [])].join(':')).join(',')}`} target="_blank" className={button}>Voir</a>
                                        <button type="button" onClick={() => void decide(row, 'accept', voter)} className={button}>Accepter pour tout le monde</button>
                                    </div>
                                </div>
                            ))}
                            <div className="mt-4 grid gap-2 sm:flex sm:flex-wrap">
                                <a href={href} target="_blank" className="btn-smooth inline-flex min-h-11 items-center justify-center rounded-full bg-white px-4 text-sm font-semibold text-black md:min-h-9">Ouvrir la comparaison</a>
                                <button type="button" onClick={() => void decide(row, 'keep')} className={button}>Le calage est bon</button>
                                <button type="button" onClick={() => void decide(row, 'redo')} className={button}>Refaire la recherche</button>
                                <button type="button" onClick={() => void decide(row, 'none')} className={button}>Aucun calage possible</button>
                            </div>
                        </li>
                    );
                })}
            </ul>
        </Card>
    );
}
