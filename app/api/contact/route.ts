import { getCloudflareContext } from '@opennextjs/cloudflare';
import { contactEmail, parseContact } from '@/lib/contact';
import { rateLimitKey } from '@/lib/rate-limit';
import { recordServerEvent, type AnalyticsEnv } from '@/server/analytics';
import { withinBudget } from '@/server/day-budget';
import type { Limiter } from '@/server/env';
import { readText } from '@/server/http';

const SENDER = 'contact@sakugaa.com';
const MAX_BODY = 30_000;
const ALLOWED_ORIGIN = 'https://sakugaa.com';

interface ContactEnv extends AnalyticsEnv {
    EMAIL?: { send(message: { to: string; from: { email: string; name: string }; replyTo?: string; subject: string; text: string; html: string }): Promise<unknown> };
    CONTACT_LIMIT?: Limiter;
}

const reply = (status: number) => Response.json({ ok: status === 200 }, { status });

function isAllowedOrigin(request: Request): boolean {
    // Un navigateur la donne toujours avec un envoi.
    const origin = request.headers.get('origin') ?? '';
    return origin === ALLOWED_ORIGIN || (process.env.NODE_ENV !== 'production' && /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/.test(origin));
}

export async function POST(request: Request) {
    if (!isAllowedOrigin(request)) return reply(403);
    if (!request.headers.get('content-type')?.startsWith('application/json')) return reply(415);

    const raw = await readText(request, MAX_BODY).catch(() => null);
    if (raw === null) return reply(413);

    let body: unknown;
    try {
        body = JSON.parse(raw);
    } catch {
        return reply(400);
    }

    // Champ piège rempli : on répond « envoyé » au robot sans rien envoyer.
    if ((body as { website?: unknown } | null)?.website) return reply(200);

    const contact = parseContact(body);
    if (!contact) return reply(400);

    const env = getCloudflareContext().env as unknown as ContactEnv;
    if (!env.EMAIL || !env.CONTACT_EMAIL) {
        console.error('Contact : EMAIL ou CONTACT_EMAIL non configuré');
        return reply(503);
    }

    const key = rateLimitKey(request);
    if (env.CONTACT_LIMIT && !(await env.CONTACT_LIMIT.limit({ key })).success) return reply(429);
    // Base en panne : le message part quand même.
    if (!await withinBudget(request, env, 'contact').catch(() => true)) return reply(429);

    try {
        await env.EMAIL.send({
            to: env.CONTACT_EMAIL,
            from: { email: SENDER, name: 'Sakugaa' },
            ...(contact.email && { replyTo: contact.email }),
            ...contactEmail(contact),
        });
        recordServerEvent(env, request, 'contact');
        return reply(200);
    } catch (error) {
        console.error('Contact : envoi refusé', (error as { code?: string }).code ?? 'inconnu');
        return reply(502);
    }
}
