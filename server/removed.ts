/**
 * Liste des clips retirés (voir lib/removed.ts). Elle est dans la base et non dans le dépôt, qui est public.
 * Le bouton est sur la page du clip, et /admin permet de le remettre.
 */
import { excerptName, EXCERPT_WIDTHS } from '../lib/excerpt';
import { frameStoreKey, type FrameStore } from '../lib/frame-key';
import type { Removed } from '../lib/removed';
import { previewStoreKey } from '../lib/preview-image';
import { smallStoreKey } from '../lib/small-image';
import type { Database } from './env';
import { keptList, orNone } from './kept';
import { now } from './session';

interface Row { id: number; file: string; at: number }

/** Un clip retiré disparaît donc partout en une minute ou deux. */
const kept = keptList<Row, Removed>({
    key: 'https://sakugaa.com/__removed',
    name: 'Clips retirés',
    read: db => orNone(db.prepare('SELECT id, file, at FROM removed_clips').all<Row>().then(({ results }) => results)),
    toList: rows => ({
        clips: new Set(rows.map(row => row.id)),
        files: rows.map(row => row.file),
        version: rows.length ? `-${rows.length}-${Math.max(...rows.map(row => row.at))}` : '',
    }),
});
export const removedClips = kept.current;

export const listRemoved = (db: Database) =>
    orNone(db.prepare('SELECT id, title, at FROM removed_clips ORDER BY at DESC').all<{ id: number; title: string; at: number }>().then(({ results }) => results));

/** « file » : le nom de son fichier, sans extension. */
export async function removeClip(db: Database, store: FrameStore | undefined, clip: { id: number; file: string; title: string }): Promise<void> {
    await db.prepare('CREATE TABLE IF NOT EXISTS removed_clips (id INTEGER PRIMARY KEY, file TEXT NOT NULL, title TEXT NOT NULL, at INTEGER NOT NULL)').run();
    await db.prepare('INSERT OR REPLACE INTO removed_clips (id, file, title, at) VALUES (?, ?, ?, ?)').bind(clip.id, clip.file, clip.title, now()).run();
    await kept.refresh(db);
    if (store) await deleteCopies(store, clip.file);
}

export async function restoreClip(db: Database, id: number): Promise<void> {
    await db.prepare('DELETE FROM removed_clips WHERE id = ?').bind(id).run();
    await kept.refresh(db);
}

/** Images et extraits gardés par le site : ils seront refaits si le clip revient. */
async function deleteCopies(store: FrameStore, file: string): Promise<void> {
    // Une vidéo a une image par instant montré : « xxx.mp4.jpg », « xxx.mp4@1.500.jpg »…
    const starts = [frameStoreKey(`${file}.mp4`).replace(/\.jpg$/, ''), smallStoreKey(file), previewStoreKey(file), ...EXCERPT_WIDTHS.map(width => excerptName(width, file))];
    for (const prefix of starts) {
        for (let more = true; more;) {
            const { objects, truncated } = await store.list({ prefix });
            if (objects.length) await store.delete(objects.map(({ key }) => key));
            more = truncated;
        }
    }
}
