/** Les barres de recherche, telles qu'on s'en sert. Le détail des résultats est vérifié à part (tests/search). */
import type { Page } from '@playwright/test';
import { expect, test } from './site';

const options = (page: Page) => page.getByRole('option');
const asked = (page: Page) => new URL(page.url()).searchParams.get('search');
async function type(page: Page, text: string, name?: string) {
    const bar = page.getByRole('combobox', name ? { name } : {}).first();
    await bar.click();
    await bar.fill('');
    await bar.pressSequentially(text, { delay: 25 });
    return bar;
}

test('proposer, choisir à la souris, au clavier, ou juste « Entrée »', async ({ page }) => {
    await page.goto('/');
    await type(page, 'my hero aca');
    await expect(options(page).first()).toContainText(/my hero academia/i);
    await options(page).first().click();
    await expect(page).toHaveURL(/my[_-]hero[_-]academia/);
    await expect(page.locator('main a[href^="/clips/"]').first()).toBeVisible();

    await page.goto('/animations');
    let bar = await type(page, 'chainsaw');
    await expect(options(page).first()).toContainText(/chainsaw man/i);
    await bar.press('ArrowDown');
    await expect(page.locator('[role=option][aria-selected=true]')).toHaveCount(1);
    await bar.press('Escape');
    await expect(options(page)).toHaveCount(0);

    await page.goto('/');
    bar = await type(page, 'chainsaw man');
    await bar.press('Enter');
    await expect.poll(() => page.url(), '« Entrée » sur l\'accueil').toContain('chainsaw');

    for (const [text, tag] of [['進撃の巨人', 'shingeki_no_kyojin'], ['narutoo', 'naruto'], ['yutaka nakamura', 'yutaka_nakamura'], ['onepiece', 'one_piece']] as const) {
        await page.goto('/animations');
        bar = await type(page, text);
        await bar.press('Enter');
        await expect.poll(() => asked(page) ?? page.url(), `« ${text} »`).toContain(tag);
    }
});

test('rien trouvé : la page le dit, et vider la recherche ramène aux clips', async ({ page }) => {
    await page.goto('/animations');
    const bar = await type(page, 'zzqxwv');
    await bar.press('Enter');
    await expect.poll(() => asked(page)).toBe('zzqxwv');
    await expect(page.locator('main a[href^="/clips/4000"]')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'No clips found' })).toBeVisible();
    await page.getByRole('link', { name: 'Browse all clips' }).click();
    await expect.poll(() => asked(page)).toBeNull();
    await expect(page.locator('main a[href^="/clips/"]').first()).toBeVisible();
});

test('chercher un anime, un animateur', async ({ page }) => {
    for (const [path, name, text, found] of [['/anime', 'Search an anime', 'one pie', 'One Piece'], ['/anime', 'Search an anime', 'ナルト', 'Naruto'], ['/artists', 'Search an animator', 'nakamura yu', 'Yutaka Nakamura']] as const) {
        await page.goto(path);
        await type(page, text, name);
        await expect(options(page).first(), `« ${text} »`).toContainText(new RegExp(found, 'i'));
        await options(page).first().click();
        await expect(page).toHaveURL(new RegExp(`${path}/`));
        await expect(page.locator('h1')).toContainText(found);
    }
});
