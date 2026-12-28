/**
 * Où en sont les clips proposés par les visiteurs. worker.ts le lit (server/posts.ts) et le range ici pour les pages,
 * comme lib/removed.ts.
 */
export interface Posting {
    /** Tout le monde peut en proposer. Sinon, seulement l'administrateur. */
    open: boolean;
    /** Clips publiés. */
    count: number;
    /** Change avec eux : leurs pages déjà prêtes sont alors refaites. */
    version: string;
}

/** Clips publiés, sauf ceux d'un compte bloqué. */
export const PUBLISHED = "FROM posts p JOIN users u ON u.id = p.user_id WHERE p.status = 'published' AND u.banned = 0";

const shared = globalThis as { sakugaaPosting?: WeakMap<object, Posting> };
const requests = () => shared.sakugaaPosting ??= new WeakMap();

export const keepPosting = (context: object, posting: Posting) => { requests().set(context, posting); };
export const postingOf = (context: object): Posting => requests().get(context) ?? { open: false, count: 0, version: '' };
