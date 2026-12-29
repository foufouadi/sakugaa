"use client";

import { useEffect, useRef, useState } from "react";
import { button, Card, moment, Nothing, plural } from "@/components/admin-ui";
import { api, errorCode } from "@/lib/account";
import type { MatchRow, MatchState } from "@/server/matches";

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

const GROUPS: Record<MatchState, { label: string; hint: string; none: string }> = {
    flagged: { label: 'Signalés', hint: 'Quelqu\'un a répondu « No », et aucune correction n\'attend un deuxième avis. À toi de décider.', none: 'Aucun clip signalé.' },
    trial: { label: 'Corrigés', hint: 'Un visiteur a refait le calage. Il est montré aux suivants : deux « Yes » de connexions différentes le gardent pour tout le monde, un seul « No » le retire. Rien à faire de ton côté.', none: 'Aucune correction en attente.' },
    pending: { label: 'Pas encore vérifiés', hint: 'L\'analyse a été faite une fois et sert à tout le monde, mais moins de deux personnes ont répondu « Yes ».', none: 'Tout est vérifié.' },
    checked: { label: 'Vérifiés', hint: 'Deux personnes sont d\'accord, ou tu as décidé. Ces calages restent, même quand la recherche change.', none: 'Aucun clip vérifié pour l\'instant.' },
    old: { label: 'À revoir', hint: 'Des visiteurs s\'en sont servis, mais la recherche a changé depuis. Ouvre-en une : l\'analyse se refait toute seule, puis reviens ici pour dire si elle est bonne.', none: 'Tout est à jour.' },
};
const ALL = { label: 'Toutes', hint: 'Toutes les comparaisons dont des visiteurs se sont servis : les signalées d\'abord, puis les plus ouvertes.', none: 'Aucune comparaison pour l\'instant.' };
const STEP = 12;

type Decide = (row: MatchRow, action: 'keep' | 'redo' | 'none' | 'accept', voter?: string) => void;

function Comparison({ row, named, decide }: { row: MatchRow; named: boolean; decide: Decide }) {
    const { pair, leftId, rightId, people, good, bad, verified, empty, ready, last, state } = row;
    const known = Boolean(leftId && rightId);
    // Sans les numéros des clips, le serveur les cherche chez Sakugabooru, puis ouvre la comparaison.
    const href = known ? `/clips/${leftId}?compare=1&with=${rightId}` : `/api/admin/matches/${pair}/open`;
    const facts = [
        named && GROUPS[state].label,
        people > 0 && `ouvert par ${plural(people, 'personne')}`, (good > 0 || bad > 0) && `${good} oui, ${bad} non`,
        empty === 1 && 'aucun calage trouvé', verified === 1 && 'validé par toi', verified === 2 && 'validé par des visiteurs', moment.format(new Date(last * 1000)),
    ].filter(Boolean).join(' · ');
    return (
        <li className="min-w-0">
            <a href={href} target="_blank" aria-label="Ouvrir la comparaison" className="block hover:opacity-80"><Images pair={pair} /></a>
            <p className="mt-2 text-[13px] text-muted-foreground first-letter:uppercase">{facts}</p>
            {row.wrong.length > 0 && known && (
                <div className="mt-2 flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground">
                    Images signalées
                    {/* Nouvel onglet : la liste reste ouverte pendant la vérification. */}
                    {row.wrong.map(({ frame, drawing, time, votes }) => (
                        <a key={frame} href={`${href}&at=${time}`} target="_blank" title={`Dessin ${drawing}`} className={`${button} tabular-nums`}>
                            {frame}{votes > 1 && <span className="ml-1.5 text-muted-foreground">{votes} fois</span>}
                        </a>
                    ))}
                </div>
            )}
            {known && row.proposed.map(({ voter, fixes, shown }, index) => (
                <div key={voter} className="mt-3">
                    <p className="text-[13px] text-muted-foreground">Correction {index + 1}{shown && ', montrée aux visiteurs'} : {fixes.map(({ frame, drawing, none }) => (none ? `pas de dessin à l'image ${frame}` : `image ${frame} avec dessin ${drawing}`)).join(', ')}</p>
                    <div className="mt-1.5 flex flex-wrap gap-2">
                        <a href={`${href}&at=${fixes[0]?.time}&fix=${voter}`} target="_blank" className={button}>Voir</a>
                        <button type="button" onClick={() => decide(row, 'accept', voter)} className={button}>Accepter pour tout le monde</button>
                    </div>
                </div>
            ))}
            <div className="mt-3 flex flex-wrap gap-2">
                <a href={href} target="_blank" className={button}>Ouvrir</a>
                {known && ready === 1 && (state !== 'checked' || verified !== 1) && <button type="button" onClick={() => decide(row, 'keep')} className={button}>{state === 'trial' ? <>Garder celui d&apos;avant</> : <>C&apos;est bon</>}</button>}
                {known && ready === 1 && <button type="button" onClick={() => decide(row, 'redo')} className={button}>Refaire l&apos;analyse</button>}
                {known && (state === 'flagged' || (!ready && state !== 'checked')) && <button type="button" onClick={() => decide(row, 'none')} className={button}>Aucun calage possible</button>}
            </div>
        </li>
    );
}

/** Toutes les comparaisons utilisées, rangées selon ce que les visiteurs en disent. */
export function AdminMatches({ rows, failed, onDone }: { rows: MatchRow[] | null; failed: string; onDone: () => Promise<void> }) {
    const [chosen, setChosen] = useState<MatchState | 'all' | null>(null);
    const [shown, setShown] = useState(STEP);
    const [problem, setProblem] = useState('');
    const decide: Decide = (row, action, voter) => {
        setProblem('');
        api(`admin/matches/${row.pair}/${action}`, 'POST', { clips: [row.leftId, row.rightId], voter }).then(onDone).catch(error => setProblem(errorCode(error)));
    };
    // Au retour d'une comparaison ouverte dans un autre onglet, sa nouvelle analyse est là.
    const reload = useRef(onDone);
    useEffect(() => { reload.current = onDone; });
    useEffect(() => {
        const back = () => { if (document.visibilityState === 'visible') void reload.current(); };
        document.addEventListener('visibilitychange', back);
        return () => document.removeEventListener('visibilitychange', back);
    }, []);
    const of = (state: MatchState | 'all') => rows?.filter(row => state === 'all' || row.state === state) ?? [];
    // On arrive sur ce qui attend une décision.
    const group = chosen ?? (of('flagged').length || !rows ? 'flagged' : 'pending');
    const list = of(group);
    const { hint, none } = group === 'all' ? ALL : GROUPS[group];

    return (
        <Card>
            <div role="group" aria-label="Clips" className="flex flex-wrap gap-2">
                {(['all', ...Object.keys(GROUPS)] as (MatchState | 'all')[]).map(id => (
                    <button key={id} type="button" aria-pressed={id === group} onClick={() => { setChosen(id); setShown(STEP); }}
                        className={`inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors md:min-h-9 touch-manipulation ${id === group ? 'border-white bg-white text-black' : 'border-border text-muted-foreground hover:text-foreground'}`}>
                        {(id === 'all' ? ALL : GROUPS[id]).label}{rows && <span className="tabular-nums opacity-60">{of(id).length}</span>}
                    </button>
                ))}
            </div>
            <p className="mt-4 text-sm text-muted-foreground">{hint}</p>
            {(problem || failed) && <p role="alert" className="mt-2 text-sm text-rose-400">Ça n&apos;a pas marché ({problem || failed}).</p>}
            {rows && !list.length && <Nothing>{none}</Nothing>}
            <ul className="mt-5 grid grid-cols-1 gap-x-6 gap-y-8 empty:hidden md:grid-cols-2 xl:grid-cols-3">
                {list.slice(0, shown).map(row => <Comparison key={row.pair} row={row} named={group === 'all'} decide={decide} />)}
            </ul>
            {list.length > shown && <button type="button" onClick={() => setShown(shown + STEP)} className={`${button} mt-6`}>Voir plus ({list.length - shown})</button>}
        </Card>
    );
}
