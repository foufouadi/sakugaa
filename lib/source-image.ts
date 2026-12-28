import { cachedFetch } from '@/lib/edge-cache';
import { SOURCE_HEADERS } from '@/lib/source-headers';

/** Rien d'autre ne passe par le site. */
const IMAGE = /^image\/(jpe?g|png|gif|webp)\b/i;

/**
 * Le navigateur va chercher l'image lui-même chez Sakugabooru, comme il le fait déjà pour les vidéos :
 * il y arrive souvent quand Cloudflare n'y arrive pas. La raison est lue par worker.ts pour les
 * statistiques, puis retirée.
 */
const fromSource = (url: string, reason: string) =>
    new Response(null, { status: 302, headers: { Location: url, 'Cache-Control': 'no-store', 'X-Sakugaa-Note': `Sakugabooru image: ${reason}`.replace(/[^\x20-\x7e]/g, ' ').slice(0, 200) } });

/** Image de Sakugabooru, gardée 30 jours. Si elle n'arrive pas, une réponse à rendre telle quelle au navigateur. */
export async function sourceImage(path: string): Promise<Response> {
    const url = `https://www.sakugabooru.com/data/${path}`;
    try {
        const response = await cachedFetch(url, 2_592_000, { headers: SOURCE_HEADERS });
        if (response.ok && IMAGE.test(response.headers.get('content-type') ?? '')) return response;
        await response.body?.cancel();
        return response.status === 404 ? new Response('Not found', { status: 404 }) : fromSource(url, response.ok ? 'not an image' : `HTTP ${response.status}`);
    } catch (error) {
        console.error('Image de Sakugabooru', error);
        return fromSource(url, error instanceof Error ? error.message : 'unknown error');
    }
}
