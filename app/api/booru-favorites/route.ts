import { NextResponse } from 'next/server';
import { getCloudflareContext } from '@opennextjs/cloudflare';
import { BOORU_NAME, BOORU_PAGES } from '@/lib/account-rules';
import { rateLimitKey } from '@/lib/rate-limit';
import { getBooruFavorites } from '@/lib/sakuga';
import { readJson } from '@/server/http';

/** Un pseudo et un numéro de page. */
const MAX_BODY = 1_000;

interface LimitEnv { ACCOUNT_LIMIT?: { limit(options: { key: string }): Promise<{ success: boolean }> } }

async function isTooFast(request: Request): Promise<boolean> {
    try {
        const { ACCOUNT_LIMIT } = getCloudflareContext().env as unknown as LimitEnv;
        return ACCOUNT_LIMIT ? !(await ACCOUNT_LIMIT.limit({ key: `booru:${rateLimitKey(request)}` })).success : false;
    } catch {
        return false;
    }
}

/** Une page de favoris publics d'un compte Sakugabooru. En POST : le pseudo ne reste ni dans l'adresse ni dans un cache. */
export async function POST(request: Request) {
    if (await isTooFast(request)) return NextResponse.json({ error: 'slow' }, { status: 429 });
    const { name, page } = await readJson(request, MAX_BODY) ?? {};
    if (typeof name !== 'string' || !BOORU_NAME.test(name) || !Number.isInteger(page) || Number(page) < 1 || Number(page) > BOORU_PAGES) {
        return NextResponse.json({ error: 'invalid' }, { status: 400 });
    }
    try {
        return NextResponse.json(await getBooruFavorites(name, Number(page)), { headers: { 'Cache-Control': 'no-store' } });
    } catch {
        return NextResponse.json({ error: 'booru' }, { status: 502 });
    }
}
