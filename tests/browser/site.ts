import { expect, test as base, type BrowserContext, type Locator, type Page } from '@playwright/test';
import { booru, shotId, type ShotName } from '../site/booru';

/** Durée d'une image des vidéos d'essai : 23,976 images par seconde. */
export const FRAME = 1001 / 24000;
let visitors = 0;

interface Site {
    phone: boolean;
    /** Le plan d'essai de ce nom, différent sur ordinateur et sur téléphone. */
    shot: (name: ShotName) => number;
    /** Erreurs attendues par cet essai ; toutes les autres le font rater. */
    allow: (error: RegExp) => void;
    signIn: (who: 'visitor' | 'admin') => Promise<void>;
    /** E-mails envoyés par le site. */
    mails: () => Promise<{ text: string; to: string; replyTo?: string }[]>;
    sql: (query: string) => Promise<Record<string, unknown>[]>;
    /** Une autre personne, ailleurs, avec son propre navigateur. */
    someoneElse: () => Promise<Page>;
    /** La même personne, avec une autre adresse : les limites par minute repartent de zéro. */
    moveAway: () => Promise<void>;
}

const address = () => ({ 'cf-connecting-ip': `10.${process.pid % 250}.${++visitors >> 8}.${visitors & 255}` });

/** Les fichiers de Sakugabooru sont imités ; tout autre site est coupé. */
async function prepare(context: BrowserContext, errors: string[], url: string) {
    await context.setExtraHTTPHeaders(address());
    // Déjà venu : la suite ouvre tant de pages d'un coup que le site ferait patienter les nouveaux.
    await context.addCookies([{ name: 'real_browser', value: '1', url }]);
    await context.route(url => url.hostname !== 'localhost' && url.protocol.startsWith('http'), async route => {
        const url = new URL(route.request().url());
        if (!/(^|\.)sakugabooru\.com$/.test(url.hostname)) return route.abort();
        const answer = booru(url, await route.request().headerValue('range'));
        await route.fulfill({ status: answer.status, headers: { ...Object.fromEntries(answer.headers), 'access-control-allow-origin': '*' }, body: Buffer.from(await answer.arrayBuffer()) }).catch(() => undefined);
    });
    context.on('weberror', error => { errors.push(`erreur dans la page : ${error.error()}`); });
    context.on('console', message => { if (message.type() === 'error') errors.push(`${message.text()} ${message.location().url}`); });
}

/** Le petit serveur des essais (tests/site/server.ts). */
async function ask<T>(path: string): Promise<T> {
    const answer = await fetch(`http://127.0.0.1:${process.env.TEST_TOOLS}${path}`);
    if (!answer.ok) throw new Error(`Base des essais : ${await answer.text()}`);
    return answer.json() as Promise<T>;
}

export const test = base.extend<{ site: Site }>({
    site: [async ({ context, browser, contextOptions, baseURL }, use, info) => {
        const errors: string[] = [];
        const allowed: RegExp[] = [];
        const others: BrowserContext[] = [];
        const phone = info.project.name === 'téléphone';
        await prepare(context, errors, baseURL!);
        await use({
            phone,
            shot: name => shotId(name, phone),
            allow: error => { allowed.push(error); },
            signIn: who => context.addCookies([['__Host-session', `${who}-token`], ['signed_in', '1']].map(([name, value]) => ({ name: name!, value: value!, url: baseURL!.replace('http:', 'https:'), secure: true }))),
            mails: () => ask('/mails'),
            sql: query => ask(`/sql?${new URLSearchParams({ q: query })}`),
            someoneElse: async () => {
                const other = await browser.newContext({ ...contextOptions, baseURL: baseURL! });
                others.push(other);
                await prepare(other, errors, baseURL!);
                return other.newPage();
            },
            moveAway: () => context.setExtraHTTPHeaders(address()),
        });
        for (const other of others) await other.close();
        expect(errors.filter(error => !allowed.some(one => one.test(error))), 'aucune erreur dans la page').toEqual([]);
    }, { auto: true }],
});
export { expect };

/** Déplace un curseur, comme un doigt sur la barre. */
export const slide = (bar: Locator, value: number) => bar.evaluate((input: HTMLInputElement, to) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, String(to));
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
}, value);
