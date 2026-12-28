/**
 * Clips retirés du site à la demande de leur auteur (voir « Removal requests », app/legal). worker.ts lit la liste
 * (server/removed.ts), refuse leurs fichiers, et la range ici pour lib/sakuga.ts, qui les enlève de toutes les pages.
 * La clé est le contexte de la requête, le même objet des deux côtés.
 */
export interface Removed {
    clips: ReadonlySet<number>;
    /** Noms des fichiers, sans extension : une vidéo et toutes ses images portent le même. */
    files: readonly string[];
    /** Change avec la liste : les pages déjà prêtes sont alors refaites. */
    version: string;
}

/** Cette adresse est-elle celle d'un fichier d'un clip retiré ? */
export const isRemovedFile = ({ files }: Removed, address: string) => files.some(file => address.toLowerCase().includes(file));

const shared = globalThis as { sakugaaRemoved?: WeakMap<object, Removed> };
const requests = () => shared.sakugaaRemoved ??= new WeakMap();

export const keepRemoved = (context: object, removed: Removed) => { requests().set(context, removed); };

/** « clip » : son numéro, ou l'adresse d'un de ses fichiers. */
export function isRemoved(context: object, clip: number | string): boolean {
    const removed = requests().get(context);
    return removed !== undefined && (typeof clip === 'number' ? removed.clips.has(clip) : isRemovedFile(removed, clip));
}
