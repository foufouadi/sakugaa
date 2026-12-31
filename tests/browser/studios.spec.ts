/** Studios : leurs pages, les saisons d'un anime qui en change, et ce qui arrive quand un visiteur en signale un faux. */
import type { Page } from '@playwright/test';
import { animeClip, seasonClip } from '../site/booru';
import { expect, test } from './site';

const main = (page: Page) => page.locator('main');
/** Le studio affiché sur la page d'un clip. */
const studio = (page: Page) => main(page).locator('dl a[href^="/studios/"]');
const clips = (page: Page) => main(page).locator('a[href^="/clips/"]').evaluateAll(all => [...new Set(all.map(one => Number(/\d+/.exec(one.getAttribute('href')!)![0])))].sort((a, b) => a - b));
const seasons = (...list: (1 | 2 | 3 | 4)[]) => list.flatMap(season => [0, 1, 2].map(n => seasonClip(season, n)));

type Site = Parameters<Parameters<typeof test>[2]>[0]['site'];
/** Le propriétaire, dans son propre navigateur, sur ses propositions et signalements. */
async function owner(site: Site): Promise<Page> {
    const admin = await site.someoneElse();
    await admin.goto('/about');
    const origin = new URL(admin.url()).origin.replace('http:', 'https:');
    await admin.context().addCookies([['__Host-session', 'admin-token'], ['signed_in', '1']].map(([name, value]) => ({ name: name!, value: value!, url: origin, secure: true })));
    await admin.goto('/admin#clips');
    return admin;
}
/** Un visiteur sans compte propose un studio depuis ce clip. */
async function propose(page: Page, clip: number, name: string) {
    await page.goto(`/clips/${clip}`);
    await page.getByRole('button', { name: 'Add a tag' }).click();
    await page.getByLabel('Search a tag').fill(name);
    await page.getByRole('button', { name: new RegExp(`^${name}\\s*Studio$`, 'i') }).click();
    await expect(page.getByText('The studio goes on the whole anime or season')).toBeVisible();
    await page.getByRole('button', { name: 'Send this tag' }).click();
    await expect(page.getByText('Thanks! You\'ll see them here')).toBeVisible();
}
/** Un visiteur dit que le studio de ce clip est faux, et peut-être lequel est le bon. */
async function report(page: Page, clip: number, name: string, better?: string) {
    await page.goto(`/clips/${clip}`);
    await page.getByRole('button', { name: 'Add a tag' }).click();
    await page.getByRole('button', { name: `${name} is wrong` }).click();
    await expect(page.getByText('Thanks, I\'ll check it')).toBeVisible();
    if (!better) return;
    await page.getByLabel('Which studio is it? (optional)').fill(better);
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.getByLabel('Which studio is it? (optional)')).toHaveCount(0);
}
const accept = (site: Site, clip: number, tag: string, work: string) => site.sql(`INSERT INTO clip_tags (clip, tag, kind, status, series, title, image, created_at, decided_at) VALUES (${clip}, '${tag}', 'studio', 'accepted', '${work}', 'Clip ${clip}', '', 1, 1)`);
const kept = async (site: Site, clip: number) => (await site.sql(`SELECT tag, status, series FROM clip_tags WHERE clip = ${clip} ORDER BY tag`)).map(({ tag, status, series }) => `${tag} ${status} ${series}`);

test('la liste des studios : ceux qui ont des clips, et rien d\'autre', async ({ page, site }) => {
    site.allow(/status of 404/);
    await page.goto('/animations');
    await main(page).getByRole('link', { name: 'Studios', exact: true }).click();
    await expect(page.locator('h1')).toHaveText('Studios');
    for (const [name, count] of [['Wit Studio', '1 anime'], ['MAPPA', '2 anime'], ['Sunrise', '1 anime']]) await expect(main(page).getByRole('link', { name: new RegExp(`${name}.*${count}`) })).toBeVisible();
    await expect(main(page).getByText(/nowhere/i)).toHaveCount(0);
    await page.getByLabel('Search a studio').fill('mapp');
    await page.getByRole('option', { name: /MAPPA/ }).click();
    await expect(page).toHaveURL(/\/studios\/mappa$/);
    expect((await page.goto('/studios/nowhere-studio'))?.status(), 'un studio sans clip n\'a pas de page').toBe(404);
    expect((await page.goto('/studios/never-heard-of-it'))?.status()).toBe(404);
    const map = await (await page.request.get('/sitemap.xml')).text();
    for (const path of ['/studios', '/studios/wit-studio', '/studios/mappa']) expect(map).toContain(`<loc>https://sakugaa.com${path}</loc>`);
    expect(map).not.toContain('nowhere');
});

test('la page d\'un studio : ses saisons seulement, ses anime, son titre', async ({ page }) => {
    await page.goto('/studios');
    await main(page).getByRole('link', { name: /Wit Studio/ }).click();
    await expect(page).toHaveURL(/\/studios\/wit-studio$/);
    await expect(page.locator('h1')).toHaveText('Wit Studio');
    expect(await page.title()).not.toMatch(/[:|]/);
    expect(await clips(page), 'les trois premières saisons, pas la dernière').toEqual(seasons(1, 2, 3));
    await expect(main(page).getByText('9 clips', { exact: true })).toBeVisible();
    await expect(main(page).getByRole('navigation', { name: 'Anime' }).getByRole('link'), 'un anime partagé est montré saison par saison').toHaveText([1, 2, 3].map(n => `Shingeki No Kyojin Season ${n}`));

    await main(page).getByRole('navigation', { name: 'Anime' }).getByRole('link').nth(1).click();
    await expect(page).toHaveURL(/\/anime\/shingeki-no-kyojin\?tags=season%3A2/);
    await expect.poll(() => clips(page)).toEqual(seasons(2));

    await page.goto('/studios/mappa');
    const found = await clips(page);
    expect(seasons(4).every(id => found.includes(id)), 'la dernière saison').toBe(true);
    expect(found.some(id => seasons(1, 2, 3).includes(id)), 'pas les premières').toBe(false);
    await page.getByRole('link', { name: 'All studios' }).click();
    await expect(page).toHaveURL(/\/studios$/);
});

test('un clip porte le studio de sa saison, et son lien mène au studio', async ({ page }) => {
    for (const [season, name] of [[1, 'wit studio'], [2, 'wit studio'], [3, 'wit studio'], [4, 'mappa']] as const) {
        await page.goto(`/clips/${seasonClip(season, 1)}`);
        await expect(studio(page), `saison ${season}`).toHaveText([name]);
    }
    await studio(page).click();
    await expect(page.locator('h1')).toHaveText('MAPPA');
});

test('proposer un studio : la saison du clip est choisie d\'avance, et lui seul est accepté', async ({ page, site }) => {
    // Deux saisons différentes : l'essai sur ordinateur ne gêne pas celui sur téléphone.
    const [season, name] = site.phone ? [3, 'shaft'] as const : [2, 'gainax'] as const;
    await propose(page, seasonClip(season), name);
    expect(await kept(site, seasonClip(season))).toContain(`${name} waiting season:${season} shingeki_no_kyojin`);
    const visitor = await site.someoneElse();
    await visitor.goto(`/clips/${seasonClip(season)}`);
    await expect(studio(visitor), 'rien de plus avant l\'accord du propriétaire').toHaveText(['wit studio']);

    const admin = await owner(site);
    const row = admin.locator('li li').filter({ has: admin.locator(`input[value="${name}"]`) });
    await expect(row.getByLabel('Clips de ce studio')).toHaveValue(`shingeki_no_kyojin season:${season}`);
    await row.getByRole('button', { name: 'Accepter', exact: true }).click();
    await expect.poll(() => kept(site, seasonClip(season))).toContain(`${name} accepted shingeki_no_kyojin season:${season}`);

    await visitor.goto(`/clips/${seasonClip(season, 2)}`);
    await expect(studio(visitor), 'un autre clip de la même saison').toHaveText([/wit studio|shaft|gainax/, /wit studio|shaft|gainax/]);
    await expect(studio(visitor).filter({ hasText: name })).toHaveCount(1);
    await visitor.goto(`/clips/${seasonClip(1, 2)}`);
    await expect(studio(visitor), 'pas les autres saisons').toHaveText(['wit studio']);

    await admin.reload();
    await admin.locator('summary', { hasText: 'accepté' }).first().click();
    await admin.locator('li').filter({ hasText: new RegExp(`^${name}`) }).getByRole('button', { name: 'Retirer' }).click();
    await expect.poll(() => kept(site, seasonClip(season))).toContain(`${name} refused shingeki_no_kyojin season:${season}`);
});

for (const action of ['Remplacer', 'Retirer partout', 'Garder'] as const) test(`« Wrong? », puis « ${action} » dans l'admin`, async ({ page, site }) => {
    const anime = { Remplacer: ['space_dandy', 'kill_la_kill'], 'Retirer partout': ['mawaru_penguindrum', 'flip_flappers'], Garder: ['dennou_coil', 'ninku'] }[action][Number(site.phone)]!;
    const [clip, seen, other] = [animeClip(anime), animeClip(anime, 1), animeClip(anime, 2)];
    await accept(site, clip, 'madhouse', anime);
    const admin = await owner(site);
    // La liste gardée en mémoire est relue après une réponse du propriétaire.
    const refresh = () => admin.evaluate(() => fetch('/api/admin/tags/refuse', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ clip: 1, tags: [{ tag: 'nothing' }] }) }).then(answer => answer.status));
    expect(await refresh()).toBe(200);

    await report(page, seen, 'madhouse', action === 'Remplacer' ? 'Kyoani' : undefined);
    const visitor = await site.someoneElse();
    await visitor.goto(`/clips/${seen}`);
    await expect(studio(visitor), 'rien ne change avant la réponse du propriétaire').toHaveText(['madhouse']);

    await admin.reload();
    const row = admin.locator('li').filter({ hasText: `sur tout ${anime.replace(/_/g, ' ')}` }).filter({ has: admin.getByRole('button', { name: 'Garder' }) });
    await expect(row.getByText('Signalé 1 fois')).toBeVisible();
    if (action === 'Remplacer') await expect(row.getByLabel('Ce serait'), '« Kyoani » est reconnu').toHaveValue('kyoto animation');
    await row.getByRole('button', { name: action, exact: true }).click();
    await expect(row, 'le signalement est traité').toHaveCount(0);

    await visitor.goto(`/clips/${other}`);
    if (action === 'Remplacer') {
        await expect(studio(visitor), 'tous les clips de l\'anime').toHaveText(['kyoto animation']);
        expect(await kept(site, clip)).toEqual([`kyoto_animation accepted ${anime}`, `madhouse refused ${anime}`]);
    } else if (action === 'Retirer partout') {
        await expect(studio(visitor)).toHaveCount(0);
        expect(await kept(site, clip)).toEqual([`madhouse refused ${anime}`]);
    } else {
        await expect(studio(visitor)).toHaveText(['madhouse']);
        // Signalé de nouveau : il ne revient pas dans la liste.
        await site.moveAway();
        await report(page, seen, 'madhouse');
        await admin.reload();
        await expect(admin.getByRole('heading', { name: 'Tags proposés par les visiteurs' })).toBeVisible();
        await expect(row).toHaveCount(0);
    }
});
