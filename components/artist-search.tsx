"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { familyOf, partHref, seasonNumber, type AnimeParts } from "@/lib/anime-parts";
import { animeHref, artistHref } from "@/lib/featured-artists";
import { nameKey } from "@/lib/name-key";
import { askedSeason } from "@/lib/season";
import { prettyTag } from "@/lib/pretty-tag";
import { isOtherScript, loadAnimeNames, loadAnimeParts, readList } from "@/lib/tag-index";
import { track, trackSearch } from "@/lib/track";
import { buildTypoIndex, closest } from "@/lib/typos";

/** « keys » : le nom et, pour un anime, ses autres noms (« Attack on Titan »), prêts à comparer. */
type Artist = [name: string, count: number, keys: string[]];
const MAX_RESULTS = 8;

type Kind = 'artist' | 'anime';

const KINDS = {
    artist: { file: '/artists.json', href: artistHref, name: prettyTag, label: 'Search an animator', empty: 'No animator found' },
    anime: { file: '/anime.json', href: animeHref, name: prettyTag, label: 'Search an anime', empty: 'No anime found' },
};

// Les milliers de noms ne sont téléchargés que si le visiteur utilise la recherche.
const lists = new Map<string, Promise<Artist[]>>();
function loadList(kind: Kind, text: string) {
    const key = kind === 'anime' && isOtherScript(text) ? 'anime, tous les noms' : kind;
    let list = lists.get(key);
    if (!list) {
        list = Promise.all([
            readList<[string, number][]>(KINDS[kind].file),
            kind === 'anime' ? loadAnimeNames(text) : {} as Record<string, string[]>,
        ])
            .then(([entries, names]) => entries.map(([name, count]): Artist => [name, count, [name, ...(names[name] ?? [])].map(nameKey)]))
            .catch(() => { lists.delete(key); return []; });
        lists.set(key, list);
    }
    return list;
}

const typosOf = (artists: Artist[]) => buildTypoIndex(artists.flatMap(artist => artist[2].map(key => ({ key, count: artist[1], value: artist }))));

/** Ce que la liste propose pour ce texte. */
function choicesFor(kind: Kind, value: string, artists: Artist[], parts: AnimeParts, typos: ReturnType<typeof typosOf>) {
    const config = KINDS[kind];
    // Les mots peuvent être tapés dans n'importe quel ordre : « nakamura yutaka ».
    // « snk s2 » : on cherche « snk », puis sa saison 2.
    const asked = kind === 'anime' ? askedSeason(nameKey(value)) : null;
    const words = (asked?.rest || nameKey(value)).split(' ').filter(Boolean);
    const results: Artist[] = [];
    if (words.join('').length >= 2) {
        for (const artist of artists) {
            if (artist[2].some(key => words.every(word => key.includes(word)))) results.push(artist);
            if (results.length === MAX_RESULTS) break;
        }
        // Rien ne correspond : c'est peut-être une faute de frappe.
        if (!results.length) results.push(...closest(typos, words.join(' '), MAX_RESULTS));
    }
    const choices = results.map(artist => ({ artist, href: config.href(artist[0]), name: config.name(artist[0]), count: artist[1] }));
    if (asked?.rest) {
        const seasons = new Map(results.flatMap(artist => {
            const part = familyOf(parts, artist[0])?.parts.find(p => seasonNumber(p) === asked.season);
            return part ? [[part[0], { artist, href: partHref(part[0]), name: `${prettyTag(artist[0]).replace(/ Series$/, '')} · ${part[1]}`, count: part[2] }] as const] : [];
        }));
        if (seasons.size) choices.splice(0, choices.length, ...seasons.values());
    }
    return choices;
}

/** Recherche d'un animateur ou d'un anime par son nom, qui mène à sa page. */
export function ArtistSearch({ kind = 'artist' }: { kind?: Kind }) {
    const config = KINDS[kind];
    const router = useRouter();
    const [pending, startTransition] = useTransition();
    const [artists, setArtists] = useState<Artist[]>([]);
    const [parts, setParts] = useState<AnimeParts>({});
    const [value, setValue] = useState('');
    const [open, setOpen] = useState(false);
    const [selected, setSelected] = useState(0);

    const typos = useMemo(() => typosOf(artists), [artists]);
    const choices = choicesFor(kind, value, artists, parts, typos);
    const showList = open && nameKey(value).replace(/ /g, '').length >= 2 && artists.length > 0;

    const go = (choice: typeof choices[number]) => {
        trackSearch(value, [choice.artist[0]]);
        setOpen(false);
        startTransition(() => router.push(choice.href));
    };

    const submit = () => {
        const choice = choices[selected];
        if (choice) return go(choice);
        if (!value.trim()) return;
        // Entrée avant la fin du téléchargement : on attend la liste au lieu de ne rien faire.
        startTransition(async () => {
            const [list, names] = await Promise.all([loadList(kind, value), kind === 'anime' ? loadAnimeParts() : {}]);
            const [first] = choicesFor(kind, value, list, names, typosOf(list));
            if (first) go(first);
            else track('empty', value.trim());
        });
    };

    const onKeyDown = (event: React.KeyboardEvent) => {
        if (event.key === 'Escape') setOpen(false);
        if (choices.length === 0 || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) return;
        event.preventDefault();
        const step = event.key === 'ArrowDown' ? 1 : -1;
        setSelected((selected + step + choices.length) % choices.length);
    };

    return (
        <form role="search" className="relative w-full lg:w-[420px]" onSubmit={(event) => { event.preventDefault(); submit(); }}>
            <Search className="absolute left-5 top-1/2 -translate-y-1/2 h-[18px] w-[18px] text-muted-foreground pointer-events-none" aria-hidden="true" />
            <input
                type="text"
                role="combobox"
                aria-label={config.label}
                aria-expanded={showList}
                aria-controls="artist-results"
                aria-activedescendant={showList && choices[selected] ? `artist-result-${selected}` : undefined}
                aria-autocomplete="list"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                placeholder={`${config.label}...`}
                className="w-full pl-12 pr-12 py-3.5 bg-card border border-border focus:border-white/35 rounded-full text-base text-foreground placeholder:text-muted-foreground focus:outline-none transition-colors duration-200"
                value={value}
                onFocus={() => { setOpen(true); void loadList(kind, value).then(setArtists); if (kind === 'anime') void loadAnimeParts().then(setParts); }}
                onChange={(event) => { setValue(event.target.value); setSelected(0); setOpen(true); void loadList(kind, event.target.value).then(setArtists); }}
                onKeyDown={onKeyDown}
                onBlur={() => setOpen(false)}
            />
            {pending && <span className="absolute right-5 top-1/2 -mt-2 w-4 h-4 border-2 border-white/25 border-t-white rounded-full animate-spin" role="status" aria-label="Loading" />}

            {showList && (
                <ul id="artist-results" role="listbox" className="rise absolute top-[calc(100%+8px)] inset-x-0 bg-card border border-border rounded-2xl overflow-hidden z-50 p-1.5 shadow-2xl">
                    {choices.length === 0 && <li className="px-3 py-2.5 text-sm text-muted-foreground">{config.empty}</li>}
                    {choices.map((choice, i) => (
                        <li
                            key={choice.href}
                            id={`artist-result-${i}`}
                            role="option"
                            aria-selected={i === selected}
                            onMouseDown={(event) => { event.preventDefault(); go(choice); }}
                            className={`flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-sm text-foreground cursor-pointer hover:bg-surface-muted ${i === selected ? 'bg-surface-muted' : ''}`}
                        >
                            <span className="truncate">{choice.name}</span>
                            <span className="shrink-0 text-xs text-muted-foreground">{choice.count.toLocaleString('en-US')} clips</span>
                        </li>
                    ))}
                </ul>
            )}
        </form>
    );
}
