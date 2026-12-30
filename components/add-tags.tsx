"use client";

import { Check, Clock, Plus, Search, X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type SubmitEvent } from "react";
import { api, errorCode, useAccount } from "@/lib/account";
import { GROUP_IDS, KNOWN_TAGS, knownGroup, loadedGroups, MAX_SENT, parseStudio, parseTag, STUDIO_NAMES, TAG_GROUPS, TAG_MAX, type AddedList, type TagGroup } from "@/lib/clip-tags";
import { fullyTimed } from "@/lib/credits";
import { openParts, useVideoLength } from "@/lib/part-panel";
import { nameKey } from "@/lib/name-key";
import { seasonTag } from "@/lib/season";
import { loadAddedTags, loadTagIndex, readList, suggest, type TagIndex } from "@/lib/tag-index";

interface Choice { name: string; kind: TagGroup }

interface Reported { clip: number; tag: string; kind: TagGroup }

interface AddTagsProps {
    clipId: number;
    title: string;
    image: string;
    /** Étiquettes que ce clip a déjà. */
    has: string[];
    /** Celles que les visiteurs ont ajoutées, et le clip d'où elles viennent : on peut les dire fausses. */
    added: Reported[];
    /** Ses anime : leurs personnages sont proposés. */
    series: string[];
    /** Sa saison, si on la connaît : un studio vaut pour toute la saison. */
    season: number | null;
    /** Animateurs connus : à partir de deux, sur une vidéo, on peut dire qui a fait quel passage. */
    artists: string[];
    isVideo: boolean;
    /** Jusqu'où l'on sait déjà qui anime, en secondes. */
    timed: number;
}

const SHOWN = 24;
const chip = "btn-smooth min-h-10 md:min-h-9 px-3.5 rounded-full border text-sm font-medium touch-manipulation inline-flex items-center gap-1.5";
const pretty = (tag: string) => tag.replace(/_/g, ' ');

const problems: Record<string, string> = {
    waiting: 'You already have a lot of tags waiting for an answer. Please try again once they are checked.',
    full: 'Too many tags are waiting right now. Please try again tomorrow.',
    day: 'That\'s a lot of tags for one day, thank you! Please come back tomorrow.',
    slow: 'You are going a bit fast. Please try again in a minute.',
};

const rootOf = (tag: string) => tag.replace(/_series$/, '');

/** Personnages connus de ces anime, écrits en entier : « Sasuke Uchiha », pas « sasuke ». */
function charactersOf(lists: Record<string, string[]>, series: string[]): string[] {
    const roots = new Set(series.map(rootOf));
    const names = Object.entries(lists).filter(([tag]) => roots.has(rootOf(tag))).flatMap(([, list]) => list).filter(name => /^\p{Lu}/u.test(name)).flatMap(name => parseTag(name) ?? []);
    const unique = [...new Set(names)];
    return unique.filter(name => !unique.some(other => other !== name && other.split('_').includes(name))).sort();
}

/** Bouton « Add a tag », et de quoi en choisir ou en proposer. Sans compte aussi. */
export function AddTags({ clipId, title, image, has, added: visible, series, season, artists, isVideo, timed }: AddTagsProps) {
    const account = useAccount();
    const id = useId();
    const [open, setOpen] = useState(false);
    const [index, setIndex] = useState<TagIndex | null>(null);
    const [added, setAdded] = useState<AddedList>([]);
    const [people, setPeople] = useState<string[]>([]);
    const [waiting, setWaiting] = useState<string[]>([]);
    const [text, setText] = useState('');
    /** null : toutes les catégories. */
    const [group, setGroup] = useState<TagGroup | null>(null);
    /** Catégorie choisie pour l'étiquette qu'on crée ; sans choix, celle de l'onglet. */
    const [newKind, setNewKind] = useState<TagGroup | null>(null);
    const [chosen, setChosen] = useState<Choice[]>([]);
    /** Animateurs qu'il vient d'envoyer : on lui demande quel passage. */
    const [animators, setAnimators] = useState<string[]>([]);
    const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
    const [problem, setProblem] = useState('');
    const [reported, setReported] = useState<string[]>([]);
    /** Le bon studio, si le visiteur le connaît. */
    const [better, setBetter] = useState('');
    const [corrected, setCorrected] = useState<string[]>([]);
    const inputRef = useRef<HTMLInputElement>(null);
    const signedIn = Boolean(account);
    const videoLength = useVideoLength();
    /** Seul, un animateur a tout fait ; et quand tout le clip a ses noms, il n'y a plus rien à demander. */
    const several = isVideo && !fullyTimed(timed, videoLength) && new Set([...artists, ...animators]).size > 1;

    useEffect(() => {
        if (!open) return;
        let here = true;
        const keep = <T,>(set: (value: T) => void) => (value: T) => { if (here) set(value); };
        void loadTagIndex().then(keep(setIndex));
        // Un personnage n'est proposé que sur les clips de son anime.
        const roots = new Set(series.map(rootOf));
        void loadAddedTags().then(keep(list => setAdded(list.filter(([, kind, , from]) => kind !== 'character' || from.some(tag => roots.has(rootOf(tag)))))));
        readList<Record<string, string[]>>('/characters.json').then(keep(lists => setPeople(charactersOf(lists, series))), () => {});
        if (signedIn) api<{ waiting: { tag: string }[] }>(`tags?clip=${clipId}`).then(keep(data => setWaiting(data.waiting.map(({ tag }) => tag))), () => {});
        inputRef.current?.focus({ preventScroll: true });
        return () => { here = false; };
        // « series » est un nouveau tableau à chaque rendu de la page.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, signedIn, clipId]);

    const groups = useMemo(() => loadedGroups(added), [added]);
    const taken = new Set([...has, ...waiting, ...chosen.map(({ name }) => name)]);
    const isFree = (name: string) => !taken.has(name);
    const typed = parseTag(text);

    /** Ce qui correspond au texte tapé : les personnages de cet anime d'abord. */
    const matches: Choice[] = (() => {
        const key = nameKey(text);
        if (key.length < 2 || !index) return [];
        const starts = (name: string) => ` ${nameKey(name)}`.includes(` ${key}`);
        const found: Choice[] = [
            ...people.filter(starts).map(name => ({ name, kind: 'character' as const })),
            ...added.filter(([name]) => starts(name)).map(([name, kind]) => ({ name, kind })),
            ...(KNOWN_TAGS.studio ?? []).filter(name => starts(name) || Object.entries(STUDIO_NAMES).some(([other, tag]) => tag === name && other.startsWith(key))).map(name => ({ name, kind: 'studio' as const })),
            ...suggest(index, text, (name, kind) => kind === 'a' || (kind === 't' && knownGroup(name) !== undefined), 8).map(({ name, kind }) => ({ name, kind: kind === 'a' ? 'animator' as const : knownGroup(name)! })),
        ];
        return found.filter(({ name }, i) => found.findIndex(other => other.name === name) === i);
    })();
    const inGroup = (kind: TagGroup): Choice[] => [...new Set([...(kind === 'character' ? people : []), ...groups[kind], ...KNOWN_TAGS[kind] ?? []])].map(name => ({ name, kind }));
    /** Toutes : une de chaque catégorie à tour de rôle, pour en voir de chacune. */
    const everything = () => {
        const lists = GROUP_IDS.map(inGroup);
        return Array.from({ length: Math.max(...lists.map(items => items.length)) }, (_, i) => lists.flatMap(items => items[i] ?? [])).flat();
    };
    const list: Choice[] = text.trim() ? matches : group ? inGroup(group) : everything();
    const kind = newKind ?? group ?? 'other';
    const free = list.filter(({ name }) => isFree(name));
    const shown = free.slice(0, SHOWN);
    /** Trouvées, mais déjà sur ce clip ou déjà choisies : à dire, sinon elles semblent manquer. */
    const there = text.trim() ? matches.filter(({ name }) => !isFree(name) && name !== typed) : [];
    const isNew = typed !== null && isFree(typed) && !matches.some(({ name }) => name === typed);
    const already = typed !== null && (has.includes(typed) ? 'This clip already has that tag.' : waiting.includes(typed) ? 'You already sent that one. It is waiting to be checked.' : '');

    const pick = (choice: Choice) => {
        if (chosen.length >= MAX_SENT) return;
        setChosen([...chosen, choice]);
        setText('');
        setNewKind(null);
        setState('idle');
        setProblem('');
        inputRef.current?.focus({ preventScroll: true });
    };
    const submit = (event: SubmitEvent) => {
        event.preventDefault();
        // Entrée choisit l'étiquette tapée, sinon la première proposée, sinon la crée ; elle n'envoie jamais rien.
        const exact = matches.find(({ name }) => name === typed && isFree(name)) ?? shown[0] ?? (isNew && index ? { name: typed, kind } : undefined);
        if (text.trim() && exact) pick(exact);
    };
    const send = async () => {
        setState('sending');
        setProblem('');
        try {
            await api('tags', 'POST', { clip: clipId, title, image, series: [...(season ? [seasonTag(season)] : []), ...series], tags: chosen });
            setAnimators([...animators, ...chosen.filter(({ kind }) => kind === 'animator').map(({ name }) => name)]);
            setWaiting([...waiting, ...chosen.map(({ name }) => name)]);
            setChosen([]);
            setState('sent');
        } catch (error) {
            setState('idle');
            setProblem(problems[errorCode(error)] ?? 'This did not work. Please try again.');
        }
    };

    const report = async ({ clip: from, tag }: Reported) => {
        setProblem('');
        setReported(list => [...list, tag]);
        try {
            await api('tags/wrong', 'POST', { clip: clipId, title, image, from, tag });
        } catch (error) {
            setReported(list => list.filter(other => other !== tag));
            setProblem(errorCode(error) === 'day' ? 'That\'s a lot of reports for one day, thank you! Please come back tomorrow.' : problems[errorCode(error)] ?? 'This did not work. Please try again.');
        }
    };

    const correct = async (event: SubmitEvent, { clip: from, tag }: Reported) => {
        event.preventDefault();
        const name = parseStudio(better);
        if (!name || name === tag) return setProblem(name ? 'That is the one you just reported.' : 'Please use plain letters and numbers, like “Wit Studio”.');
        setProblem('');
        try {
            await api('tags/wrong', 'POST', { clip: clipId, title, image, from, tag, better: name });
            setCorrected([...corrected, tag]);
            setBetter('');
        } catch (error) {
            setProblem(problems[errorCode(error)] ?? 'This did not work. Please try again.');
        }
    };

    if (!open) {
        return (
            <div className="mt-5 flex flex-wrap gap-2">
                <button type="button" onClick={() => setOpen(true)} className={`${chip} border-dashed border-white/25 text-muted-foreground hover:border-white/50 hover:text-foreground`}>
                    <Plus size={16} aria-hidden="true" /> Add a tag
                </button>
                {several && (
                    <button type="button" onClick={() => openParts(clipId, '', animators)} className={`${chip} border-dashed border-white/25 text-muted-foreground hover:border-white/50 hover:text-foreground`}>
                        <Clock size={16} aria-hidden="true" /> Who animated which part?
                    </button>
                )}
            </div>
        );
    }
    return (
        <div role="group" aria-labelledby={`${id}-title`} className="mt-5 rounded-2xl border border-border bg-card p-5 md:p-6">
            <div className="flex items-start justify-between gap-4">
                <div>
                    <h2 id={`${id}-title`} className="text-lg font-bold text-foreground">Add tags to this clip</h2>
                    <p className="mt-1 text-sm text-muted-foreground">They help people find it. I check each one before it shows up.</p>
                </div>
                <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="btn-smooth -mr-2 -mt-2 h-11 w-11 shrink-0 grid place-items-center rounded-full text-muted-foreground hover:text-foreground"><X size={18} aria-hidden="true" /></button>
            </div>

            <form role="search" onSubmit={submit} className="relative mt-4">
                <Search className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <input
                    ref={inputRef}
                    type="text"
                    aria-label="Search a tag"
                    placeholder="Search a tag, or type a new one"
                    value={text}
                    onChange={event => { setText(event.target.value); setState('idle'); }}
                    maxLength={TAG_MAX}
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    className="h-12 w-full rounded-full border border-border bg-background pl-11 pr-4 text-base text-foreground placeholder:text-muted-foreground focus:border-white/35 focus:outline-none"
                />
            </form>

            {!text.trim() && (
                <div role="group" aria-label="Categories" className="mt-4 flex flex-wrap gap-2">
                    {([null, ...GROUP_IDS.filter(key => key !== 'other')] as const).map(key => (
                        <button key={key ?? 'all'} type="button" aria-pressed={key === group} title={key ? TAG_GROUPS[key].hint : undefined} onClick={() => setGroup(key)}
                            className={`${chip} ${key === group ? 'border-white bg-white text-black' : 'border-border text-muted-foreground hover:border-white/35 hover:text-foreground'}`}>
                            {key ? TAG_GROUPS[key].many : 'All'}
                        </button>
                    ))}
                </div>
            )}

            <div className="mt-4 flex max-h-64 flex-wrap gap-2 overflow-y-auto empty:hidden">
                {shown.map(choice => (
                    <button key={choice.name} type="button" onClick={() => pick(choice)} disabled={chosen.length >= MAX_SENT}
                        className={`${chip} border-border bg-surface-muted text-foreground hover:border-white/35 disabled:opacity-40`}>
                        <Plus size={14} className="text-muted-foreground" aria-hidden="true" />{pretty(choice.name)}
                        {text.trim() !== '' && <span className="text-xs text-muted-foreground">{TAG_GROUPS[choice.kind].label}</span>}
                    </button>
                ))}
            </div>
            {!text.trim() && !shown.length && <p className="mt-4 text-sm text-muted-foreground">{group === 'animator' || group === 'studio' ? `Type the name of the ${group} above.` : 'Nothing in this category yet. Type the first one above.'}</p>}
            {!text.trim() && free.length > shown.length && <p className="mt-3 text-sm text-muted-foreground">And {free.length - shown.length} more. Type a name to find it.</p>}
            {there.length > 0 && <p role="status" className="mt-4 text-sm text-muted-foreground">Already there: <span className="text-foreground">{there.map(({ name }) => pretty(name)).join(', ')}</span></p>}

            {text.trim() !== '' && (already ? <p role="status" className="mt-4 text-sm text-muted-foreground">{already}</p>
                : typed === null ? text.trim().length > 1 && <p role="status" className="mt-4 text-sm text-muted-foreground">Please use plain letters and numbers, like “Sasuke Uchiha”.</p>
                    : isNew && index && (
                        <div className="mt-4 rounded-xl border border-dashed border-white/20 p-4">
                            <p className="text-sm text-foreground">{there.length + shown.length > 0 ? 'Not in the list? Create it.' : 'This tag doesn\'t exist yet. You can create it.'}</p>
                            <p id={`${id}-kind`} className="mt-3 text-sm text-muted-foreground">What is it? (optional)</p>
                            <div role="group" aria-labelledby={`${id}-kind`} className="mt-2 flex flex-wrap gap-2">
                                {GROUP_IDS.filter(key => key !== 'other').map(key => (
                                    <button key={key} type="button" aria-pressed={key === kind} title={TAG_GROUPS[key].hint} onClick={() => setNewKind(key === kind ? 'other' : key)}
                                        className={`${chip} ${key === kind ? 'border-white/60 bg-white/15 text-foreground' : 'border-border text-muted-foreground hover:border-white/35 hover:text-foreground'}`}>
                                        {key === kind && <Check size={14} aria-hidden="true" />}{TAG_GROUPS[key].label}
                                    </button>
                                ))}
                            </div>
                            <button type="button" onClick={() => pick({ name: typed, kind })} disabled={chosen.length >= MAX_SENT}
                                className="btn-smooth mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-foreground px-6 py-2 text-sm font-semibold text-background hover:bg-white disabled:opacity-40 sm:w-auto touch-manipulation [overflow-wrap:anywhere]">
                                <Plus size={16} className="shrink-0" aria-hidden="true" /> Add “{pretty(typed)}”
                            </button>
                        </div>
                    ))}

            {chosen.length > 0 && (
                <div className="mt-5 border-t border-border pt-5">
                    <p className="text-sm text-muted-foreground">Your tags{chosen.length >= MAX_SENT && ` (${MAX_SENT} at a time)`}</p>
                    <ul className="mt-2 flex flex-wrap gap-2">
                        {chosen.map(({ name, kind }) => (
                            <li key={name}>
                                <button type="button" onClick={() => setChosen(chosen.filter(other => other.name !== name))} aria-label={`Remove ${pretty(name)}`}
                                    className={`${chip} border-white/30 bg-[#262630] text-foreground hover:border-white/50`}>
                                    {pretty(name)} <span className="text-xs text-muted-foreground">{kind !== 'other' && TAG_GROUPS[kind].label}</span> <X size={14} aria-hidden="true" />
                                </button>
                            </li>
                        ))}
                    </ul>
                    {chosen.some(({ kind }) => kind === 'studio') && series.length > 0 && <p className="mt-3 text-sm text-muted-foreground">The studio goes on the whole anime or season, not just this clip</p>}
                    <button type="button" onClick={() => void send()} disabled={state === 'sending'}
                        className={`btn-smooth mt-4 h-11 w-full rounded-full border px-6 text-sm font-semibold disabled:opacity-60 sm:w-auto touch-manipulation ${text.trim() ? 'border-white/25 text-foreground hover:border-white/50' : 'border-transparent bg-foreground text-background hover:bg-white'}`}>
                        {state === 'sending' ? 'Sending…' : `Send ${chosen.length === 1 ? 'this tag' : `these ${chosen.length} tags`}`}
                    </button>
                </div>
            )}
            {several && animators.map(name => (
                <button key={name} type="button" onClick={() => openParts(clipId, name, animators)} className={`${chip} mt-3 border-dashed border-white/25 text-left text-foreground hover:border-white/50`}>
                    <Clock size={16} className="shrink-0" aria-hidden="true" /> Which part did {pretty(name)} animate?
                </button>
            ))}
            {state === 'sent' && <p role="status" className="mt-5 flex items-center gap-2 text-sm text-foreground"><Check size={16} className="text-emerald-400" aria-hidden="true" /> Thanks! You&apos;ll see them here once I&apos;ve checked them.</p>}
            {visible.length > 0 && (
                <div className="mt-5 border-t border-border pt-4">
                    <p className="text-sm text-muted-foreground">Added by visitors</p>
                    <ul className="mt-1">
                        {visible.map(row => (
                            <li key={row.tag} className="text-sm text-foreground">
                                <div className="flex min-h-11 items-center justify-between gap-3">
                                <span className="min-w-0 [overflow-wrap:anywhere]">{pretty(row.tag)}</span>
                                {reported.includes(row.tag) ? <span role="status" className="shrink-0 text-muted-foreground">Thanks, I&apos;ll check it</span>
                                    : <button type="button" onClick={() => void report(row)} aria-label={`${pretty(row.tag)} is wrong`} className="btn-smooth -mr-2 min-h-11 shrink-0 px-2 text-muted-foreground underline underline-offset-4 hover:text-foreground touch-manipulation">Wrong?</button>}
                                </div>
                                {row.kind === 'studio' && reported.includes(row.tag) && !corrected.includes(row.tag) && (
                                    <form onSubmit={event => void correct(event, row)} className="mb-2 mt-1">
                                        <label htmlFor={`${id}-better`} className="text-muted-foreground">Which studio is it? (optional)</label>
                                        <div className="mt-2 flex gap-2">
                                            <input id={`${id}-better`} list={`${id}-studios`} value={better} onChange={event => setBetter(event.target.value)} maxLength={TAG_MAX} autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="Wit Studio"
                                                className="h-11 min-w-0 flex-1 rounded-full border border-border bg-background px-4 text-base text-foreground placeholder:text-muted-foreground focus:border-white/35 focus:outline-none" />
                                            <button type="submit" disabled={!better.trim()} className="btn-smooth h-11 shrink-0 rounded-full border border-white/25 px-5 font-semibold text-foreground hover:border-white/50 disabled:opacity-40 touch-manipulation">Send</button>
                                        </div>
                                        <datalist id={`${id}-studios`}>{(KNOWN_TAGS.studio ?? []).filter(name => name !== row.tag).map(name => <option key={name} value={pretty(name)} />)}</datalist>
                                    </form>
                                )}
                            </li>
                        ))}
                    </ul>
                </div>
            )}
            {problem && <p role="alert" className="mt-4 text-sm text-rose-400">{problem}</p>}
            {waiting.length > 0 && <p className="mt-4 text-sm text-muted-foreground">Waiting to be checked: {waiting.map(pretty).join(', ')}</p>}
        </div>
    );
}
