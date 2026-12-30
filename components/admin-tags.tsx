"use client";

import { useEffect, useState } from "react";
import { button, Card, moment, Nothing, plural, Section, words } from "@/components/admin-ui";
import { api, errorCode } from "@/lib/account";
import { studioWorks, type AnimePart, type AnimeParts } from "@/lib/anime-parts";
import { CLIP_END, clock, GROUP_IDS, TAG_MAX, type TagGroup } from "@/lib/clip-tags";
import { playerLink } from "@/lib/player-link";
import { loadAnimeParts } from "@/lib/tag-index";
import type { PartRow } from "@/server/clip-parts";
import type { ReportRow, TagList } from "@/server/clip-tags";

const GROUP_NAMES: Record<TagGroup, string> = {
    character: 'Personnage', animator: 'Animateur', studio: 'Studio', action: 'Action', thing: 'Sujet', effect: 'Effet', technique: 'Technique', format: 'Type de dessin', other: 'Sans catégorie',
};
const field = "min-h-11 min-w-0 rounded-xl border border-border bg-background px-3 text-base text-foreground focus:border-white/40 focus:outline-none md:min-h-9 md:text-sm";

type Waiting = TagList['waiting'][number];

/** « work » : ce qu'un studio couvre, rien pour ce clip seulement. */
interface Change { name?: string; kind?: TagGroup; work?: string }

/** « shingeki_no_kyojin season:2 » → « shingeki no kyojin, saison 2 » */
const workName = (work: string) => {
    const [anime, season] = work.split(' ');
    return words(anime!) + (season ? `, saison ${season.split(':')[1]}` : '');
};
const workLabel = ([query, , count]: AnimePart) => (query.includes(' ') ? workName(query) : `Tout ${words(query)}`) + (count ? ` (${plural(count, 'clip')})` : '');

/** Les propositions faites sur un même clip, à corriger si besoin, puis à accepter ou refuser. */
function ClipTagsToCheck({ rows, animeParts, onDone }: { rows: Waiting[]; animeParts: AnimeParts; onDone: () => Promise<void> }) {
    const [changes, setChanges] = useState<Record<string, Change>>({});
    const [busy, setBusy] = useState(false);
    const [problem, setProblem] = useState('');
    const { clip, title, image } = rows[0]!;
    const change = (tag: string, next: Change) => setChanges({ ...changes, [tag]: { ...changes[tag], ...next } });
    const workOf = ({ tag, series }: Waiting) => {
        const { works, sure } = studioWorks(animeParts, series);
        return changes[tag]?.work ?? (sure ? works[0]![0] : '');
    };
    const act = async (action: 'accept' | 'refuse', list: Waiting[]) => {
        setBusy(true);
        setProblem('');
        try {
            await api(`admin/tags/${action}`, 'POST', { clip, tags: list.map(row => ({ tag: row.tag, name: changes[row.tag]?.name ?? row.tag, kind: changes[row.tag]?.kind ?? row.kind, work: workOf(row) })) });
            await onDone();
        } catch (error) {
            const code = errorCode(error);
            setProblem(code === 'name' ? 'Ce nom n\'est pas possible : lettres sans accent et chiffres seulement.' : code === 'recent' ? 'Reconnecte-toi d\'abord.' : `Ça n'a pas marché (${code}).`);
        }
        setBusy(false);
    };

    return (
        <li className="grid gap-4 py-5 first:pt-0 last:pb-0 sm:grid-cols-[11rem_1fr]">
            <a href={`/clips/${clip}`} target="_blank" className="group min-w-0 text-sm font-medium text-foreground">
                {image && <img src={image} alt="" width={352} height={198} loading="lazy" className="mb-2 aspect-video w-full rounded-xl bg-white/5 object-cover" />}
                <span className="group-hover:underline [overflow-wrap:anywhere]">{title || `Clip ${clip}`}</span>
            </a>
            <div className="min-w-0">
                <ul className="space-y-4 md:space-y-2.5">
                    {rows.map(row => (
                        <li key={row.tag}>
                            <div className="flex flex-wrap items-center gap-2">
                                <input aria-label="Nom" defaultValue={words(row.tag)} onChange={event => change(row.tag, { name: event.target.value })} maxLength={TAG_MAX} autoComplete="off" autoCapitalize="none" spellCheck={false} className={`${field} w-full sm:w-48`} />
                                <select aria-label="Catégorie" defaultValue={row.kind} onChange={event => change(row.tag, { kind: event.target.value as TagGroup })} className={`${field} w-full sm:w-40`}>
                                    {GROUP_IDS.map(id => <option key={id} value={id}>{GROUP_NAMES[id]}</option>)}
                                </select>
                                {(changes[row.tag]?.kind ?? row.kind) === 'studio' && (
                                    <select aria-label="Clips de ce studio" value={workOf(row)} onChange={event => change(row.tag, { work: event.target.value })} className={`${field} w-full sm:w-72`}>
                                        {studioWorks(animeParts, row.series).works.map(work => <option key={work[0]} value={work[0]}>{workLabel(work)}</option>)}
                                        <option value="">Ce clip seulement</option>
                                    </select>
                                )}
                                <button type="button" disabled={busy} onClick={() => void act('accept', [row])} className={`${button} !border-white !bg-white !text-black disabled:opacity-50`}>Accepter</button>
                                <button type="button" disabled={busy} onClick={() => void act('refuse', [row])} className={`${button} disabled:opacity-50`}>Refuser</button>
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">{row.name ? `De ${row.name}` : 'D\'un visiteur sans pseudo'}, le {moment.format(new Date(row.at * 1000))} · {row.uses ? `tag déjà accepté sur ${plural(row.uses, 'clip')}` : 'jamais accepté ailleurs'}</p>
                        </li>
                    ))}
                </ul>
                {rows.length > 1 && (
                    <div className="mt-4 flex flex-wrap gap-2">
                        <button type="button" disabled={busy} onClick={() => void act('accept', rows)} className={`${button} disabled:opacity-50`}>Tout accepter</button>
                        <button type="button" disabled={busy} onClick={() => void act('refuse', rows)} className={`${button} disabled:opacity-50`}>Tout refuser</button>
                    </div>
                )}
                {problem && <p role="alert" className="mt-3 text-sm text-rose-400">{problem}</p>}
            </div>
        </li>
    );
}

const span = ({ start, stop }: PartRow) => `${start ? `de ${clock(start)}` : 'du début'} ${stop === CLIP_END ? 'à la fin' : `à ${clock(stop)}`}`;
/** La page du clip, qui repasse ce passage en boucle ; jusqu'à la fin, elle s'ouvre à son début. */
const partHref = ({ clip, start, stop }: PartRow) => playerLink(clip, stop === CLIP_END ? { time: start } : { loop: { from: start, to: stop } });

/** Un passage et son animateur, à regarder, puis à accepter ou refuser. */
function PartToCheck({ row, onDone }: { row: PartRow; onDone: () => Promise<void> }) {
    const [name, setName] = useState(words(row.artist));
    const [busy, setBusy] = useState(false);
    const [problem, setProblem] = useState('');
    const act = async (action: 'accept' | 'refuse') => {
        setBusy(true);
        setProblem('');
        try {
            await api(`admin/parts/${action}`, 'POST', { id: row.id, name });
            await onDone();
        } catch (error) {
            const code = errorCode(error);
            setProblem(code === 'recent' ? 'Reconnecte-toi d\'abord.' : `Ça n'a pas marché (${code}).`);
        }
        setBusy(false);
    };
    return (
        <li className="grid gap-4 py-5 first:pt-0 last:pb-0 sm:grid-cols-[11rem_1fr]">
            <a href={partHref(row)} target="_blank" className="group min-w-0 text-sm font-medium text-foreground">
                {row.image && <img src={row.image} alt="" width={352} height={198} loading="lazy" className="mb-2 aspect-video w-full rounded-xl bg-white/5 object-cover" />}
                <span className="group-hover:underline [overflow-wrap:anywhere]">{row.title || `Clip ${row.clip}`}</span>
            </a>
            <div className="min-w-0">
                <p className="text-sm text-foreground"><strong className="tabular-nums">{span(row)}</strong> <a href={partHref(row)} target="_blank" className="ml-1 text-muted-foreground underline underline-offset-4 hover:text-foreground">Voir ce passage</a></p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                    <input aria-label="Animateur" value={name} onChange={event => setName(event.target.value)} maxLength={TAG_MAX} autoComplete="off" autoCapitalize="none" spellCheck={false} className={`${field} w-full sm:w-48`} />
                    <button type="button" disabled={busy} onClick={() => void act('accept')} className={`${button} !border-white !bg-white !text-black disabled:opacity-50`}>Accepter</button>
                    <button type="button" disabled={busy} onClick={() => void act('refuse')} className={`${button} disabled:opacity-50`}>Refuser</button>
                </div>
                <p className="mt-2 text-sm text-muted-foreground [overflow-wrap:anywhere]">{row.note ? <>Comment il le sait : <span className="text-foreground">{row.note}</span></> : 'Il ne dit pas comment il le sait.'}</p>
                <p className="mt-1 text-xs text-muted-foreground">{row.name ? `De ${row.name}` : 'D\'un visiteur sans pseudo'}, le {moment.format(new Date(row.at * 1000))}</p>
                {problem && <p role="alert" className="mt-3 text-sm text-rose-400">{problem}</p>}
            </div>
        </li>
    );
}

/** Une étiquette acceptée que des visiteurs disent fausse. */
function Report({ row, onReplace, onRemove, onKeep }: { row: ReportRow; onReplace: (name: string) => void; onRemove: () => void; onKeep: () => void }) {
    const [name, setName] = useState(words(row.better ?? ''));
    const wide = row.kind === 'studio' && row.series !== '';
    return (
        <li className="grid gap-4 py-5 first:pt-0 last:pb-0 sm:grid-cols-[11rem_1fr]">
            <a href={`/clips/${row.seen}`} target="_blank" className="group min-w-0 text-sm font-medium text-foreground">
                {row.image && <img src={row.image} alt="" width={352} height={198} loading="lazy" className="mb-2 aspect-video w-full rounded-xl bg-white/5 object-cover" />}
                <span className="group-hover:underline [overflow-wrap:anywhere]">{row.title || `Clip ${row.seen}`}</span>
            </a>
            <div className="min-w-0">
                <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]"><strong className="font-medium text-foreground">{words(row.tag)}</strong> ({GROUP_NAMES[row.kind]}){wide && ` sur tout ${workName(row.series)}`}</p>
                {row.better && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                        <label className="flex w-full items-center gap-2 sm:w-auto">Ce serait <input value={name} onChange={event => setName(event.target.value)} maxLength={TAG_MAX} autoComplete="off" autoCapitalize="none" spellCheck={false} className={`${field} flex-1 sm:w-48`} /></label>
                        <button type="button" disabled={!name.trim()} onClick={() => onReplace(name)} className={`${button} !border-white !bg-white !text-black disabled:opacity-50`}>Remplacer</button>
                    </div>
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" onClick={onRemove} className={button}>{wide ? 'Retirer partout' : 'Retirer'}</button>
                    <button type="button" onClick={onKeep} className={button}>Garder</button>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">Signalé {plural(row.count, 'fois', 'fois')}, la première le {moment.format(new Date(row.at * 1000))}</p>
            </div>
        </li>
    );
}

/** Étiquettes et passages proposés par les visiteurs, et les derniers acceptés. */
export function AdminTags({ list, onDone }: { list: TagList | null; onDone: () => Promise<void> }) {
    const [problem, setProblem] = useState('');
    const [animeParts, setAnimeParts] = useState<AnimeParts>({});
    useEffect(() => { void loadAnimeParts().then(setAnimeParts); }, []);
    if (!list) return null;
    const clips = [...Map.groupBy(list.waiting, row => row.clip).values()];
    const remove = (clip: number, tag: string) => {
        setProblem('');
        api('admin/tags/refuse', 'POST', { clip, tags: [{ tag }] }).then(onDone, (error: unknown) => setProblem(errorCode(error)));
    };
    const removePart = (id: number) => {
        setProblem('');
        api('admin/parts/refuse', 'POST', { id }).then(onDone, (error: unknown) => setProblem(errorCode(error)));
    };
    const replace = (clip: number, tag: string, name: string) => {
        setProblem('');
        api('admin/tags/replace', 'POST', { clip, tags: [{ tag, name }] }).then(onDone, (error: unknown) => setProblem(errorCode(error)));
    };
    const keep = (clip: number, tag: string) => {
        setProblem('');
        api('admin/tags/keep', 'POST', { clip, tags: [{ tag }] }).then(onDone, (error: unknown) => setProblem(errorCode(error)));
    };
    return (
        <>
        {list.reports.length > 0 && (
            <Section title="Tags signalés faux" hint="Rien ne change sur le site avant ta réponse. « Garder » ignore les prochains signalements pendant 30 jours.">
                <Card>
                    <ul className="divide-y divide-border">{list.reports.map(row => <Report key={`${row.clip}-${row.tag}-${row.better}`} row={row} onReplace={name => replace(row.clip, row.tag, name)} onRemove={() => remove(row.clip, row.tag)} onKeep={() => keep(row.clip, row.tag)} />)}</ul>
                    {problem && <p role="alert" className="mt-3 text-sm text-rose-400">Ça n&apos;a pas marché ({problem}).</p>}
                </Card>
            </Section>
        )}
        <Section title="Tags proposés par les visiteurs" hint="Personne ne les voit avant « Accepter ». Tu peux corriger le nom ou la catégorie avant.">
            <Card>
                {clips.length ? <ul className="divide-y divide-border">{clips.map(rows => <ClipTagsToCheck key={rows[0]!.clip} rows={rows} animeParts={animeParts} onDone={onDone} />)}</ul>
                    : <p className="text-sm text-muted-foreground">Aucun tag n&apos;attend ta réponse.</p>}
                <details className="mt-6 border-t border-border pt-2">
                    <summary className="min-h-11 cursor-pointer content-center text-sm text-muted-foreground hover:text-foreground">{plural(list.count, 'tag accepté', 'tags acceptés')}{list.count > list.accepted.length && `, les ${list.accepted.length} derniers`}</summary>
                    {problem && <p role="alert" className="mt-2 text-sm text-rose-400">Ça n&apos;a pas marché ({problem}).</p>}
                    {!list.accepted.length && <Nothing>Aucun pour l&apos;instant.</Nothing>}
                    <ul className="divide-y divide-border text-sm">
                        {list.accepted.map(({ clip, tag, kind, series, title }) => (
                            <li key={`${clip}-${tag}`} className="flex items-center justify-between gap-3 py-2.5">
                                <span className="min-w-0 [overflow-wrap:anywhere]">
                                    <strong className="font-medium text-foreground">{words(tag)}</strong> <span className="text-muted-foreground">({GROUP_NAMES[kind]}) sur {kind === 'studio' && series ? <>tout {workName(series)}, depuis </> : null}<a href={`/clips/${clip}`} target="_blank" className="underline underline-offset-4 hover:text-foreground">{title || clip}</a></span>
                                </span>
                                <button type="button" onClick={() => remove(clip, tag)} className={`${button} shrink-0`}>Retirer</button>
                            </li>
                        ))}
                    </ul>
                </details>
            </Card>
        </Section>
        <Section title="Qui a animé quel passage" hint="Un passage accepté s'affiche sous la vidéo, à ce moment-là. Vérifie bien l'animateur avant.">
            <Card>
                {list.parts.waiting.length ? <ul className="divide-y divide-border">{list.parts.waiting.map(row => <PartToCheck key={row.id} row={row} onDone={onDone} />)}</ul>
                    : <p className="text-sm text-muted-foreground">Aucun passage n&apos;attend ta réponse.</p>}
                {list.parts.accepted.length > 0 && (
                    <details className="mt-6 border-t border-border pt-2">
                        <summary className="min-h-11 cursor-pointer content-center text-sm text-muted-foreground hover:text-foreground">Derniers passages acceptés</summary>
                        <ul className="divide-y divide-border text-sm">
                            {list.parts.accepted.map(row => (
                                <li key={row.id} className="flex items-center justify-between gap-3 py-2.5">
                                    <span className="min-w-0 [overflow-wrap:anywhere]">
                                        <strong className="font-medium text-foreground">{words(row.artist)}</strong> <span className="text-muted-foreground">{span(row)}, sur <a href={partHref(row)} target="_blank" className="underline underline-offset-4 hover:text-foreground">{row.title || row.clip}</a></span>
                                    </span>
                                    <button type="button" onClick={() => removePart(row.id)} className={`${button} shrink-0`}>Retirer</button>
                                </li>
                            ))}
                        </ul>
                    </details>
                )}
            </Card>
        </Section>
        </>
    );
}
