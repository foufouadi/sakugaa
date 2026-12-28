/**
 * Qui anime à quel moment : sur Sakugabooru, des habitués l'écrivent en commentaire,
 * « 0:06 - 0:14 Huang ». On n'en garde que les animateurs déjà crédités sur le clip.
 */
export interface Credit {
    /** Début et fin du passage, en secondes. */
    from: number;
    to: number;
    /** Étiquettes des animateurs de ce passage. */
    artists: string[];
}

const LINE = /^\s*(?:\(c[\d\s,–-]*\)\s*)?(start|\d{1,2}:\d{2}(?:\.\d+)?)\s*(?:-|–|—|~|to)\s*(end|\d{1,2}:\d{2}(?:\.\d+)?)\s*[:–-]?\s*(.+)$/i;
/** « 0:23 » puis « 0:24 » : des secondes entières, pas un trou. */
const SMALL_GAP = 1.05;

function seconds(text: string): number {
    if (/^start$/i.test(text)) return 0;
    if (/^end$/i.test(text)) return Infinity;
    const [minutes, rest] = text.split(':');
    return Number(minutes) * 60 + Number(rest);
}

const words = (text: string) => text.toLowerCase().split(/[^a-z0-9]+/).filter(word => word.length >= 3);

/** Surnoms reconnus : le mot écrit dans le commentaire, et l'étiquette de l'animateur. */
export type Nicknames = Record<string, string>;

/**
 * Animateurs désignés par ce texte. Un mot qui peut en désigner deux (un nom de famille
 * partagé) ne compte pas ; « hiro » suffit pour « hironori_tanaka ».
 */
function named(text: string, artists: string[], nicknames: Nicknames): string[] {
    const found = new Set<string>();
    for (const said of words(text)) {
        const matches = artists.filter(artist => words(artist).some(part => part === said || (said.length >= 4 && part.startsWith(said))));
        const match = nicknames[said] ?? (matches.length === 1 ? matches[0] : undefined);
        if (match) found.add(match);
    }
    return [...found];
}

/** Passages du commentaire le plus détaillé ; le plus récent à égalité, qui corrige souvent les autres. */
function breakdown(comments: string[]): { from: number; to: number; text: string }[] {
    let best: { from: number; to: number; text: string }[] = [];
    for (const comment of comments) {
        const lines = comment.split(/\r?\n/).flatMap(line => {
            const match = LINE.exec(line);
            if (!match) return [];
            const [from, to] = [seconds(match[1]!), seconds(match[2]!)];
            // Les précisions entre parenthèses ne nomment pas qui a fait le passage.
            return to > from ? [{ from, to, text: match[3]!.replace(/\([^)]*\)?/g, ' ').trim() }] : [];
        });
        // Une seule ligne minutée est une remarque sur un détail, pas le découpage du clip.
        if (lines.length >= 2 && lines.length >= best.length) best = lines;
    }
    return best.sort((a, b) => a.from - b.from);
}

/** Noms d'un seul mot que rien ne relie aux animateurs crédités : souvent un surnom, comme « TNK ». */
export function unknownNames(comments: string[], artists: string[]): string[] {
    const alone = breakdown(comments).filter(line => words(line.text).length === 1 && !named(line.text, artists, {}).length);
    return [...new Set(alone.map(line => words(line.text)[0]!))];
}

export function readCredits(comments: string[], artists: string[], nicknames: Nicknames = {}): Credit[] {
    const lines = breakdown(comments);
    return lines.flatMap((line, index) => {
        const next = lines[index + 1]?.from;
        const to = next !== undefined && next > line.to && next - line.to <= SMALL_GAP ? next : line.to;
        const people = named(line.text, artists, nicknames);
        return people.length ? [{ from: line.from, to, artists: people }] : [];
    });
}

/** Jusqu'où l'on sait qui anime, depuis le début et sans trou ; 0 s'il manque le début. */
export function timedUntil(credits: Credit[]): number {
    let end = 0;
    for (const { from, to } of [...credits].sort((a, b) => a.from - b.from)) {
        if (from - end > SMALL_GAP) break;
        end = Math.max(end, to);
    }
    return end;
}

/** Tout le clip a déjà ses noms. « null » : on ne connaît pas encore la durée de la vidéo. */
export const fullyTimed = (until: number, length: number | null) => until > 0 && (length === null || until >= length - SMALL_GAP);

/** Les passages des visiteurs, vérifiés un par un, passent avant ceux des commentaires ; ceux-ci restent partout ailleurs. */
export function mergeCredits(comments: Credit[], visitors: readonly { artist: string; from: number; to: number }[]): Credit[] {
    if (!visitors.length) return comments;
    const edges = [...new Set([...comments, ...visitors].flatMap(({ from, to }) => [from, to]))].sort((a, b) => a - b);
    const merged: Credit[] = [];
    for (const [i, from] of edges.slice(0, -1).entries()) {
        const to = edges[i + 1]!;
        const inside = <T extends { from: number; to: number }>(part: T) => part.from <= from && part.to >= to;
        const found = visitors.filter(inside).map(({ artist }) => artist);
        const artists = [...new Set(found.length ? found : comments.filter(inside).flatMap(credit => credit.artists))];
        const last = merged.at(-1);
        if (last && last.to === from && last.artists.join() === artists.join()) last.to = to;
        else if (artists.length) merged.push({ from, to, artists });
    }
    return merged;
}
