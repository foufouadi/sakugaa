/**
 * Le fil « For you » : quel clip vient après. Le choix se fait dans le navigateur, d'après les favoris, les likes, les clips regardés et ceux passés
 * tout de suite. Le site ne reçoit que des demandes comme « des clips de cet animateur », jamais la liste des goûts.
 */
import type { ClipCardData, ClipDetail } from '@/app/type/sakugabooru';
import { toTag } from '@/lib/pretty-tag';

export type Named = Pick<ClipCardData, 'title' | 'animators'>;

/** Ce qu'on veut voir passer : des animations finies, les dessins qui ont servi à les faire, ou les deux. */
export const KINDS = { animation: 'Animation', drawings: 'Drawings', both: 'Both' } as const;
export type Kind = keyof typeof KINDS;

/** Le reste d'un clip, demandé quand on ouvre son lecteur dans le fil. */
export type ClipFacts = Pick<ClipDetail, 'tags' | 'source' | 'fileUrl' | 'fileSize' | 'ext' | 'versions'>;

/** Un de chaque, tour à tour, puis le reste de la plus longue. */
export const alternate = <T>(one: T[], other: T[]): T[] =>
    Array.from({ length: Math.max(one.length, other.length) }, (_, i) => [...one.slice(i, i + 1), ...other.slice(i, i + 1)]).flat();

/** Les mieux notés de tout le site, et ceux du moment. Les autres sources sont un animateur ou un anime. */
export const BEST = 'best';
export const RECENT = 'recent';
export const FEED_PAGE = 40;
/** Pages où piocher : au-delà, les clips d'un animateur sont surtout des essais ou des bouts de scène. */
export const LAST_PAGE: Readonly<Record<string, number>> = { [BEST]: 25, [RECENT]: 4 };
export const LAST_TAG_PAGE = 5;

const namesOf = ({ title, animators }: Named) => ({ anime: toTag(title), artists: animators.split(', ').filter(Boolean).map(toTag) });

export interface History { favorites: Named[]; liked: Named[]; watched: Named[]; skipped: Named[] }
/** Chaque animateur et chaque anime, avec ce qu'on en pense : au-dessus de zéro, il plaît. */
export type Taste = ReadonlyMap<string, number>;

/** Un favori ou un like compte bien plus qu'un clip regardé, et le récent plus que l'ancien. */
export function readTaste({ favorites, liked, watched, skipped }: History): Taste {
    const taste = new Map<string, number>();
    const add = (clips: Named[], weight: number) => clips.forEach((clip, i) => {
        const { anime, artists } = namesOf(clip);
        const value = weight / (1 + i / 20);
        taste.set(anime, (taste.get(anime) ?? 0) + value);
        // Un plan à dix animateurs en dit peu sur chacun.
        for (const artist of artists) taste.set(artist, (taste.get(artist) ?? 0) + value / Math.sqrt(artists.length));
    });
    add(favorites, 3);
    add(liked, 2);
    add(watched, 0.5);
    add(skipped, -1);
    return taste;
}

const opinion = (taste: Taste, clip: Named) => {
    const { anime, artists } = namesOf(clip);
    return [anime, ...artists].reduce((sum, name) => sum + (taste.get(name) ?? 0), 0);
};

/** Goûts parmi lesquels choisir : assez pour varier. */
const FAVORITE_SOURCES = 15;
/** Avec moins de noms que ça, les goûts prennent moins de place : un seul favori ne doit pas remplir le fil. */
const ENOUGH = 8;
/** Un même anime ne revient pas tout de suite. */
const APART = 4;
/** Sur cinq clips, trois selon les goûts ; les autres font découvrir. */
const ROUND = [BEST, 'taste', 'taste', RECENT, 'taste'];
/** Clips comparés avant d'en choisir un. */
const CHOICES = 8;
const MAX_TRIES = 12;

interface Pool { clips: ClipCardData[]; page: number; left: number }

export class Feed {
    clips: ClipCardData[] = [];
    /** Celui à l'écran : on y revient après avoir ouvert un clip. */
    at = 0;
    private pools = new Map<string, Pool>();
    private turn = 0;

    constructor(private load: (source: string, page: number) => Promise<ClipCardData[]>, private random: () => number = Math.random) {}

    /** Un autre clip est à l'écran. */
    show(index: number) {
        this.at = index;
    }

    /** Montre ce clip tout de suite, juste après celui où on en était. */
    open(clip: ClipCardData) {
        if (this.clips[this.at]?.id === clip.id) return;
        const place = this.clips.length ? this.at + 1 : 0;
        this.clips = [...this.clips.slice(0, place), clip, ...this.clips.slice(place).filter(({ id }) => id !== clip.id)]
            .filter(({ id }, i) => id !== clip.id || i === place);
        this.at = this.clips.indexOf(clip);
    }

    private empty(source: string): boolean {
        const pool = this.pools.get(source);
        return pool?.left === 0 && !pool.clips.length;
    }

    private source(taste: Taste): string {
        const wanted = ROUND[this.turn++ % ROUND.length]!;
        if (wanted !== 'taste') return wanted;
        const liked = [...taste].filter(([name, weight]) => weight > 0 && !this.empty(name)).sort((a, b) => b[1] - a[1]).slice(0, FAVORITE_SOURCES);
        if (this.random() >= liked.length / ENOUGH) return BEST;
        let point = this.random() * liked.reduce((sum, [, weight]) => sum + weight, 0);
        return liked.find(([, weight]) => (point -= weight) <= 0)?.[0] ?? BEST;
    }

    private async pool(source: string): Promise<Pool> {
        const last = LAST_PAGE[source] ?? LAST_TAG_PAGE;
        // Les mieux notés commencent n'importe où : sinon, tout le monde verrait toujours les mêmes.
        const pool = this.pools.get(source) ?? { clips: [], page: source === BEST ? Math.floor(this.random() * last) : 0, left: last };
        this.pools.set(source, pool);
        if (!pool.clips.length && pool.left > 0) {
            const page = pool.page % last + 1;
            pool.clips = await this.load(source, page);
            pool.page = page;
            // Un nom inconnu, ou un animateur qui a peu de clips : il n'y en a pas d'autres.
            pool.left = pool.clips.length ? pool.left - 1 : 0;
        }
        return pool;
    }

    /** Ajoute un clip à la suite. Faux s'il n'y a plus rien à montrer. */
    async next(taste: Taste, seen: ReadonlySet<number>): Promise<boolean> {
        const shown = new Set(this.clips.map(({ id }) => id));
        for (let tries = 0; tries < MAX_TRIES; tries++) {
            const pool = await this.pool(this.source(taste));
            pool.clips = pool.clips.filter(({ id }) => !seen.has(id) && !shown.has(id));
            const recent = new Set(this.clips.slice(-APART).map(({ title }) => title));
            const [best] = pool.clips.slice(0, CHOICES)
                .map(clip => ({ clip, score: Math.min(3, opinion(taste, clip)) + this.random() * 4 - (recent.has(clip.title) ? 5 : 0) }))
                .sort((a, b) => b.score - a.score);
            if (!best) continue;
            pool.clips = pool.clips.filter(clip => clip !== best.clip);
            this.clips = [...this.clips, best.clip];
            return true;
        }
        return false;
    }
}
