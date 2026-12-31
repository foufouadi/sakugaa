/** Les pages : chaque lien mène là où il le dit, les filtres et les tris changent vraiment la liste. */
import type { Page } from '@playwright/test';
import { EXPLICIT } from '../site/booru';
import { expect, test } from './site';

const main = (page: Page) => page.locator('main');
const link = (page: Page, name: string) => main(page).getByRole('link', { name, exact: true }).first();
const at = (page: Page) => { const { pathname, search } = new URL(page.url()); return pathname + search; };
const clips = (page: Page) => main(page).locator('a[href^="/clips/"]');
const ids = (page: Page) => clips(page).evaluateAll(all => [...new Set(all.map(one => (one as HTMLAnchorElement).pathname))]);
/** Liens et boutons visibles qu'un clic en leur milieu n'atteindrait pas. */
const covered = (page: Page) => page.evaluate(() => [...document.querySelectorAll<HTMLElement>('main a, main button, header a, header button, footer a')].flatMap(one => {
    if (!one.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return [];
    one.scrollIntoView({ block: 'center', behavior: 'instant' });
    // Un lien coupé en deux lignes : sa première ligne.
    const { x, y, width, height } = one.getClientRects()[0] ?? new DOMRect();
    if (width < 2 || height < 2 || getComputedStyle(one).pointerEvents === 'none') return [];
    const hit = document.elementFromPoint(x + width / 2, y + height / 2);
    return !hit || one.contains(hit) || hit.contains(one) || hit.closest('a, button') ? [] : [`${(one.getAttribute('aria-label') || one.textContent || one.getAttribute('href') || '').trim().slice(0, 40)} (sous ${hit.tagName.toLowerCase()}.${String(hit.className).slice(0, 40)})`];
}));

test('menu : chaque lien ouvre sa page', async ({ page, site }) => {
    await page.goto('/about');
    for (const [name, path] of [['Clips', '/animations'], ['Trending', '/trending'], ['Anime', '/anime'], ['Animators', '/artists'], ['Updates', '/updates'], ['About', '/about'], ['Home', '/']] as const) {
        if (site.phone) {
            await page.getByRole('button', { name: 'Open menu' }).click();
            await page.locator(`#mobile-menu a[href="${path}"]`).click();
            await expect(page.locator('#mobile-menu'), 'le menu se referme').toHaveCount(0);
        } else await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name, exact: true }).click();
        await expect.poll(() => at(page), `« ${name} »`).toBe(path);
        await expect(page.locator('main h1')).toHaveCount(1);
    }
});

test('clips : trier, filtrer, changer de page, revenir', async ({ page }) => {
    await page.goto('/animations');
    const newest = await ids(page);
    expect(newest.length).toBeGreaterThan(10);
    await link(page, 'Top rated').click();
    await expect.poll(() => at(page)).toBe('/animations?sort=top');
    await expect(link(page, 'Top rated')).toHaveAttribute('aria-current', 'true');
    await expect.poll(async () => (await ids(page)).join(), 'l\'ordre change').not.toBe(newest.join());
    await link(page, 'Newest').click();
    await expect.poll(() => at(page)).toBe('/animations');
    await expect.poll(() => ids(page), 'comme au départ').toEqual(newest);

    for (const name of ['Drawings only', 'Compare with drawings']) {
        await link(page, name).click();
        await expect(link(page, name), `« ${name} » allumé`).toHaveAttribute('aria-current', 'true');
        expect(at(page)).not.toBe('/animations');
        await expect(clips(page).first()).toBeVisible();
        await link(page, name).click();
        await expect.poll(() => at(page), `« ${name} » éteint`).toBe('/animations');
    }

    const pages = page.getByRole('navigation', { name: 'Pagination' });
    await pages.getByRole('link', { name: 'Next' }).click();
    await expect.poll(() => at(page)).toBe('/animations?page=2');
    await expect.poll(async () => (await ids(page)).filter(id => newest.includes(id)), 'pas deux fois les mêmes clips').toEqual([]);
    await expect.poll(() => page.evaluate(() => scrollY), 'en haut de la page').toBeLessThan(50);
    await page.goBack();
    await expect.poll(() => ids(page)).toEqual(newest);

    await clips(page).first().click();
    await expect(page).toHaveURL(new RegExp(newest[0]!));
    await expect(page.locator('main video').first()).toBeVisible();
    await page.getByRole('link', { name: 'Back to collection' }).click();
    await expect.poll(() => at(page), 'retour à la liste').toBe('/animations');
});

test('tendances, anime, animateurs : périodes, cartes, tris', async ({ page, site }) => {
    await page.goto('/trending');
    await link(page, 'This month').click();
    await expect.poll(() => at(page)).toBe('/trending?period=month');
    await expect(clips(page).first()).toBeVisible();
    for (const [path, period] of [['/anime', 'This month'], ['/artists', 'This week']] as const) {
        await site.moveAway();
        await page.goto(path);
        await link(page, period).click();
        await expect(page).toHaveURL(/period=/);
        await expect(link(page, period)).toHaveAttribute('aria-current', 'page');
        const card = main(page).locator(`a[href^="${path}/"]`).first();
        const href = await card.getAttribute('href');
        await card.click();
        await expect.poll(() => at(page)).toBe(href);
        await expect(clips(page).first(), 'la page a des clips').toBeVisible();
        const other = await link(page, 'Top rated').getAttribute('aria-current') ? 'Newest' : 'Top rated';
        await link(page, other).click();
        await expect(link(page, other)).toHaveAttribute('aria-current', 'true');
    }
});

test('chaque page répond, a un titre, et rien ne dépasse de l\'écran', async ({ page, site }) => {
    site.allow(/status of 404/);
    await page.goto('/');
    const links = await page.locator('footer a[href^="/"]').evaluateAll(all => all.map(one => one.getAttribute('href')!));
    expect(links.length).toBeGreaterThan(3);
    const paths = new Set(['/', ...links, '/animations', '/trending', '/anime', '/artists', '/favorites', '/account', '/about', '/sakuga', '/updates', '/contact', '/privacy', '/legal', '/posts', '/posts/new', '/clips/400001', `/clips/${site.shot('steps')}`]);
    const titles = new Map<string, string>();
    for (const path of paths) {
        await site.moveAway();
        const answer = await page.goto(path);
        expect(answer?.status(), path).toBe(200);
        await expect(page.locator('h1'), `${path} : un seul grand titre`).toHaveCount(1);
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${path} : dépasse à droite`).toBeLessThanOrEqual(0);
        expect(await covered(page), `${path} : liens ou boutons cachés sous autre chose`).toEqual([]);
        titles.set(at(page).split('#')[0]!, await page.title());
    }
    const names = [...titles.values()];
    expect([...titles].filter(([, title]) => names.indexOf(title) !== names.lastIndexOf(title)), 'chaque page a son propre titre').toEqual([]);
    expect((await page.goto('/nowhere'))?.status()).toBe(404);
    await expect(page.locator('h1')).toHaveCount(1);
    expect((await page.goto('/admin'))?.status(), 'la page du propriétaire n\'existe pas pour les autres').toBe(404);
});

test('clip 18+ : flouté dans les listes, avec son étiquette', async ({ page }) => {
    await page.goto('/animations?search=chainsaw_man');
    const card = main(page).locator(`a[href="/clips/${EXPLICIT}"]`).first();
    await expect(card).toBeVisible();
    await expect(card.getByText('18+')).toBeVisible();
    await expect(card.locator('[class*="blur-2xl"]').first()).toHaveCSS('filter', /blur\(\d+px\)/);
    const others = main(page).locator('a[href^="/clips/400"]').first();
    await expect(others.locator('[class*="blur-2xl"]')).toHaveCount(0);
});

test('étapes d\'un plan : chaque étape montre son fichier', async ({ page, site }) => {
    await page.goto(`/clips/${site.shot('steps')}`);
    const steps = page.getByRole('region', { name: 'How this shot was made' }).getByRole('tab');
    await expect(steps).toHaveCount(4);
    const names = await steps.allTextContents();
    for (const [i, name] of ['Storyboard', 'Layout', 'Key animation', 'Finished'].entries()) expect(names[i]).toContain(name);
    for (let i = 0; i < 4; i++) {
        await steps.nth(i).click();
        await expect(steps.nth(i)).toHaveAttribute('aria-selected', 'true');
        const screen = page.getByRole('tabpanel');
        await expect.poll(() => screen.evaluate(box => {
            const image = box.querySelector('img');
            return Boolean(box.querySelector('video')?.readyState || (image?.complete && image.naturalWidth));
        }), `${names[i]} : quelque chose à voir`).toBe(true);
    }
});

test('images nettes : celles du bas attendent qu\'on s\'en approche', async ({ page }) => {
    const asked = new Set<string>();
    page.on('request', request => { const { pathname } = new URL(request.url()); if (pathname.startsWith('/api/frame/')) asked.add(pathname); });
    await page.goto('/animations', { waitUntil: 'networkidle' });
    const last = main(page).locator('img[alt]:not([alt=""])').last();
    await expect(last).not.toHaveAttribute('src');
    const before = asked.size;
    expect(before, 'celles du haut sont là').toBeGreaterThan(0);
    await last.scrollIntoViewIfNeeded();
    await expect(last).toHaveAttribute('src', /^\/api\/frame\//);
    await expect.poll(() => last.evaluate((image: HTMLImageElement) => image.naturalWidth), 'elle s\'affiche').toBeGreaterThan(0);
    expect(asked.size).toBeGreaterThan(before);
});
