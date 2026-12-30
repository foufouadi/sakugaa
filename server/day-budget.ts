/**
 * Ce qu'une connexion, puis tout le site, peuvent garder ou fabriquer en une journée. Au-delà, plus rien n'est gardé
 * jusqu'au lendemain, mais les pages, elles, marchent toujours. La base contient aussi les comptes, les favoris et
 * les commentaires : rien de ce que les visiteurs envoient tout seul ne doit pouvoir la remplir.
 */
import { rateLimitKey } from '../lib/rate-limit';
import { hmac } from './crypto';
import type { AccountEnv, Database } from './env';

/** Pour une connexion, et pour tout le site. */
const LIMITS = {
    /** Octets de calages (voir matches.ts). Un calage en fait quelques milliers. */
    match: { each: 1_000_000, all: 10_000_000 },
    /** Étapes des visites (voir visits.ts), effacées après 30 jours. */
    step: { each: 3_000, all: 200_000 },
    /** Images extraites. Leur total est déjà compté dans lib/frame-budget.ts. */
    frame: { each: 1_500, all: Infinity },
    /** Images à un instant précis (« ?t= ») : une partie seulement du total, pour que les cartes aient toujours les leurs. */
    moment: { each: 300, all: 3_000 },
    /** Petites versions des dessins (voir lib/small-image.ts) : Cloudflare en offre 5 000 par mois. */
    small: { each: 300, all: 1_000 },
    /** Extraits de vidéos (voir lib/excerpt.ts), comptés aussi dans lib/frame-budget.ts. */
    excerpt: { each: 60, all: 400 },
    /** Clips proposés par les visiteurs (voir posts.ts). */
    post: { each: 6, all: 60 },
    /** Étiquettes proposées par les visiteurs (voir clip-tags.ts). */
    tag: { each: 100, all: 2_000 },
    /** Les mêmes, sans compte. */
    openTag: { each: 20, all: 500 },
    /** Étiquettes signalées fausses (voir clip-tags.ts). */
    report: { each: 20, all: 300 },
    /** Likes mis ou retirés (voir likes.ts). */
    like: { each: 300, all: 20_000 },
    /** Messages de la page de contact : chacun est un e-mail. */
    contact: { each: 10, all: 100 },
};

const today = () => new Date().toISOString().slice(0, 10);

/** Créée au premier besoin. « who » : empreinte de la connexion, qui change chaque jour ; vide pour le total du site. */
let ready = false;
async function prepare(db: Database) {
    if (ready) return;
    await db.prepare('CREATE TABLE IF NOT EXISTS day_budget (day TEXT NOT NULL, what TEXT NOT NULL, who TEXT NOT NULL, used INTEGER NOT NULL, PRIMARY KEY (day, what, who)) WITHOUT ROWID').run();
    ready = true;
}

/** Compte cette demande. False s'il n'y a plus de place aujourd'hui. */
export async function withinBudget(request: Request, env: AccountEnv, what: keyof typeof LIMITS, amount = 1): Promise<boolean> {
    const db = env.DB;
    if (!db) return true;
    await prepare(db);
    const day = today();
    const { each, all } = LIMITS[what];
    const add = async (who: string) => (await db.prepare(`INSERT INTO day_budget (day, what, who, used) VALUES (?, ?, ?, ?)
        ON CONFLICT (day, what, who) DO UPDATE SET used = used + excluded.used RETURNING used`).bind(day, what, who, amount).first<{ used: number }>())?.used ?? Infinity;
    // Dans cet ordre : une connexion qui a dépassé sa part n'entame pas celle des autres.
    return await add(await hmac(env.ACCOUNT_KEY ?? 'sakugaa', `day|${day}|${rateLimitKey(request)}`)) <= each && (all === Infinity || await add('') <= all);
}

/** Efface les jours passés (toutes les 15 minutes, voir worker.ts). */
export async function cleanBudgets(env: AccountEnv): Promise<void> {
    if (!env.DB) return;
    await prepare(env.DB);
    await env.DB.prepare('DELETE FROM day_budget WHERE day < ?').bind(today()).run();
}
