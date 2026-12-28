/** Photos de profil : un petit JPEG carré, préparé par le navigateur et revérifié ici. */
import { AVATAR_MAX_BYTES, AVATAR_SIZE } from '../lib/account-rules';
import { randomToken } from './crypto';
import type { ReadyEnv } from './env';
import { jpegSize, readJpeg } from './jpeg';

/** Adresse de la nouvelle photo, ou null si le fichier est refusé. */
export async function saveAvatar(request: Request, env: ReadyEnv, userId: string): Promise<string | null> {
    const bytes = await readJpeg(request, AVATAR_MAX_BYTES);
    const size = bytes && jpegSize(bytes);
    if (size?.width !== AVATAR_SIZE || size.height !== AVATAR_SIZE) return null;
    // Nouvelle adresse à chaque photo : l'ancienne ne reste pas affichée depuis un cache.
    const id = randomToken().slice(0, 22);
    await env.DB.prepare('INSERT INTO avatars (id, user_id, image) VALUES (?, ?, ?) ON CONFLICT (user_id) DO UPDATE SET id = excluded.id, image = excluded.image')
        .bind(id, userId, bytes).run();
    return id;
}

export async function serveAvatar(id: string, env: ReadyEnv): Promise<Response> {
    const row = await env.DB.prepare('SELECT a.image FROM avatars a JOIN users u ON u.id = a.user_id WHERE a.id = ? AND u.banned = 0')
        .bind(id).first<{ image: ArrayBuffer | number[] }>();
    return new Response(row && new Uint8Array(row.image), {
        status: row ? 200 : 404,
        headers: {
            // Type imposé : le fichier ne peut pas être lu comme une page web.
            'Content-Type': 'image/jpeg',
            'X-Content-Type-Options': 'nosniff',
            'Content-Security-Policy': "default-src 'none'; sandbox",
            'Cache-Control': row ? 'public, max-age=3600' : 'no-store',
        },
    });
}
