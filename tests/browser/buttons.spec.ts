/**
 * Tous les boutons du site, cliqués un par un, page par page : aucun ne doit être bloqué, caché sous autre chose,
 * ni faire d'erreur. Un nouveau bouton est essayé tout seul, sans rien ajouter ici.
 */
import type { Locator } from '@playwright/test';
import { MOVING, STILL } from '../site/booru';
import { expect, test } from './site';

const PAGES: Record<string, { who?: 'visitor' | 'admin'; paths: string[] }> = {
    'listes et accueil': { paths: ['/', '/animations', '/animations?search=naruto', '/trending', '/anime', '/artists', '/anime/my-hero-academia', '/artists/yutaka-nakamura', '/studios', '/studios/mappa'] },
    'pages de clips': { paths: ['/clips/400001', '/clips/{steps}', '/clips/{color}', `/clips/${STILL}`, `/clips/${MOVING}`] },
    'autres pages': { paths: ['/favorites', '/account', '/about', '/sakuga', '/updates', '/contact', '/privacy', '/legal', '/posts', '/posts/new', '/nowhere'] },
    'avec un compte': { who: 'visitor', paths: ['/account', '/favorites', '/posts/new', '/clips/400003'] },
    'page du propriétaire': { who: 'admin', paths: ['/admin#apercu', '/admin#jours', '/admin#visiteurs', '/admin#contenu', '/admin#clips', '/admin#recherche', '/admin#technique', '/clips/400005'] },
};
/** Ceux-là quittent le site ou ferment le compte dont se servent les autres essais. */
const SKIP = /Delete my account|Sign out|Continue with Google|Moi seulement/;
const nameOf = (button: Locator) => button.evaluateAll(all => all.map(one => (one.getAttribute('aria-label') || one.textContent || (one as HTMLElement).title || '?').trim().slice(0, 50)));
/** « Favorite: Naruto » et « Favorite: Bleach », « 2 Clips » et « 3 Clips » : le même bouton. */
const kind = (name: string) => name.replace(/\d+/g, '').replace(/^(Favorite|Voir|Regarder|Remove|Click to zoom)\b.*/, '$1');

for (const [group, { who, paths }] of Object.entries(PAGES)) for (const pattern of paths) test(`tous les boutons, ${group} : ${pattern}`, async ({ page, site }, info) => {
    site.allow(/status of (401|403|404|429)/);
    const path = pattern.replace(/\{(\w+)\}/, (_, name: 'steps') => String(site.shot(name)));
    if (who) await site.signIn(who);
    page.on('dialog', dialog => void dialog.dismiss().catch(() => undefined));
    const buttons = page.locator('button:visible');
    const load = async () => {
        await site.moveAway();
        await page.goto('about:blank');
        await page.goto(path);
        await page.waitForLoadState('networkidle', { timeout: 3_000 }).catch(() => undefined);
    };
    await load();
    const names = await nameOf(buttons);
    const done = new Set<string>();
    const stuck: string[] = [];
    for (const [i, name] of names.entries()) {
        if (SKIP.test(name) || done.has(kind(name))) continue;
        done.add(kind(name));
        // La page a changé depuis le premier regard : on la reprend au départ.
        const place = async () => { const now = (await nameOf(buttons)).map(kind); return now[i] === kind(name) ? i : now.indexOf(kind(name)); };
        if (await place() !== i) await load();
        await expect.poll(place, `« ${name} » est toujours là`).toBeGreaterThanOrEqual(0);
        const target = buttons.nth(await place());
        await target.click({ timeout: 4_000 }).catch((error: Error) => stuck.push(`« ${name} » : ${error.message.split('\n').find(line => /intercepts|not visible|disabled|stable|outside/.test(line))?.trim() ?? error.message.split('\n')[0]}`));
        await page.waitForTimeout(120);
        await expect(page.locator('h1').first(), `la page tient encore après « ${name} »`).toBeAttached();
        const moved = page.url().split(/[?#]/)[0] !== new URL(path, page.url()).href.split(/[?#]/)[0];
        if (moved || await page.locator('dialog[open], #mobile-menu').count() || await page.evaluate(() => Boolean(document.fullscreenElement))) await load();
    }
    info.annotations.push({ type: 'détail', description: `${done.size} boutons` });
    expect(stuck, `${done.size} boutons essayés`).toEqual([]);
});
