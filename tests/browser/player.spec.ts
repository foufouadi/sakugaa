/** Le lecteur d'un clip, ses boutons, le partage, le téléchargement et l'agrandissement des dessins. */
import type { Page } from '@playwright/test';
import { MOVING, STILL } from '../site/booru';
import { expect, FRAME, slide, test } from './site';

const CLIP = 400_001;
const button = (page: Page, name: string) => page.locator('main').getByRole('button', { name, exact: true }).first();
const bar = (page: Page) => page.locator('main').getByLabel('Frame', { exact: true }).first();
const frame = async (page: Page) => Number(/Frame (\d+)/.exec(await bar(page).getAttribute('aria-valuetext') ?? '')?.[1]);
const video = <T>(page: Page, read: (one: HTMLVideoElement) => T) => page.locator('main video').first().evaluate(read);
const paused = (page: Page) => video(page, one => one.paused);
/** Tout ce que le site copie ou partage est noté, comme si on le collait ailleurs. */
const watchCopies = (page: Page) => page.addInitScript(() => {
    const copies: string[] = [];
    Object.assign(window, { copies });
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text: string) => { copies.push(text); } } });
    Object.defineProperty(navigator, 'share', { value: async (data: ShareData) => { copies.push(data.url!); } });
});
const lastCopy = async (page: Page) => new URL(await page.evaluate(() => (window as unknown as { copies: string[] }).copies.at(-1)!));

async function openPaused(page: Page, path = `/clips/${CLIP}`) {
    await page.goto(path);
    await expect.poll(() => paused(page), 'la vidéo démarre toute seule').toBe(false);
    await button(page, 'Pause').click();
    await expect.poll(() => paused(page)).toBe(true);
}

test('lecture, pause, image par image, barre, vitesse', async ({ page, site }) => {
    await openPaused(page);
    await slide(bar(page), 21);
    await expect.poll(() => frame(page), 'la barre').toBe(21);
    expect(Math.floor(await video(page, one => one.currentTime) / FRAME) + 1, 'la vidéo montre vraiment cette image').toBe(21);
    await button(page, 'Next frame').click();
    await expect.poll(() => frame(page), 'image suivante').toBe(22);
    await button(page, 'Previous frame').click();
    await button(page, 'Previous frame').click();
    await expect.poll(() => frame(page), 'images précédentes').toBe(20);

    await button(page, 'Next frame').hover();
    await page.mouse.down();
    await page.waitForTimeout(1200);
    await page.mouse.up();
    await page.waitForTimeout(200);
    const held = await frame(page);
    expect(held, 'bouton maintenu : ça défile').toBeGreaterThan(23);
    await page.waitForTimeout(400);
    expect(await frame(page), 'bouton lâché : ça s\'arrête').toBe(held);

    for (const speed of ['0.5×', '0.25×', '1×']) {
        await button(page, speed).click();
        await expect.poll(() => video(page, one => one.playbackRate), `vitesse ${speed}`).toBe(parseFloat(speed));
    }
    await button(page, 'Play').click();
    await expect.poll(() => paused(page), 'lecture').toBe(false);
    if (!site.phone) {
        await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
        await page.keyboard.press('Space');
        await expect.poll(() => paused(page), 'barre d\'espace').toBe(true);
        const before = await frame(page);
        await page.keyboard.press('ArrowLeft');
        await expect.poll(() => frame(page), 'flèche du clavier').toBe(before === 1 ? 240 : before - 1);
    }
});

test('boucle, partage d\'une image et d\'une boucle, plein écran', async ({ page }) => {
    await watchCopies(page);
    await openPaused(page);
    await slide(bar(page), 21);
    await expect.poll(() => frame(page)).toBe(21);
    const share = page.locator('main button[title="Copy a link to the frame on screen"]').first();
    await share.click();
    const link = await lastCopy(page);
    expect(link.pathname + link.search).toBe(`/clips/${CLIP}?t=${(20.5 * FRAME).toFixed(3)}`);

    await button(page, 'Loop a section').click();
    const edge = async (name: string) => Number(await page.getByLabel(name, { exact: true }).first().inputValue());
    await expect(page.getByLabel('Loop start', { exact: true }).first()).toBeVisible();
    const [from, to] = [await edge('Loop start'), await edge('Loop end')];
    expect(to).toBeGreaterThan(from);
    const seen = await video(page, one => new Promise<number[]>(done => {
        const times: number[] = [];
        const next = (_: number, { mediaTime }: { mediaTime: number }) => { times.push(mediaTime); one.requestVideoFrameCallback(next); };
        one.requestVideoFrameCallback(next);
        setTimeout(() => done(times), 3500);
    }));
    const numbers = seen.map(time => Math.round(time / FRAME) + 1);
    expect([Math.min(...numbers) >= from - 1, Math.max(...numbers) <= to + 1], `la lecture reste entre ${from} et ${to}`).toEqual([true, true]);
    expect(numbers.some((one, i) => i > 0 && one < numbers[i - 1]! - 3), 'elle recommence au début de la boucle').toBe(true);
    await share.click();
    const loop = await lastCopy(page);
    expect(loop.search).toMatch(/^\?loop=[\d.]+-[\d.]+$/);
    await button(page, 'Loop a section').click();
    await expect(page.getByLabel('Loop start', { exact: true })).toHaveCount(0);

    await button(page, 'Full screen').click();
    await expect(button(page, 'Exit full screen')).toBeVisible();
    await button(page, 'Exit full screen').click();
    await expect(button(page, 'Full screen')).toBeVisible();

    await page.goto(link.pathname + link.search);
    await expect.poll(() => frame(page), 'le lien ouvre la même image').toBe(21);
    expect(await paused(page), 'arrêtée dessus').toBe(true);
    await page.goto(loop.pathname + loop.search);
    await expect.poll(async () => [await edge('Loop start'), await edge('Loop end')], 'le lien ouvre la même boucle').toEqual([from, to]);
});

test('vidéo en panne : un message, et « Try again » la relance', async ({ page, site }) => {
    site.allow(/503|Failed to load|MEDIA_ERR/);
    let broken = true;
    await page.route(/sakugabooru\.com\/data\/[a-f0-9]+\.mp4/, route => (broken ? route.fulfill({ status: 503, body: 'down' }) : route.fallback()));
    await page.goto('/clips/400003');
    await expect(page.getByText('This video could not be loaded.')).toBeVisible({ timeout: 40_000 });
    broken = false;
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect.poll(() => video(page, one => !one.paused && one.currentTime > 0)).toBe(true);
    await expect(page.getByText('This video could not be loaded.')).toHaveCount(0);
});

test('télécharger : le bon fichier, avec un nom clair', async ({ page }) => {
    await page.goto(`/clips/${CLIP}`);
    const [file] = await Promise.all([page.waitForEvent('download'), button(page, 'Download').click()]);
    expect(file.suggestedFilename()).toBe(`sakuga-${CLIP}.mp4`);
    const size = await file.createReadStream().then(async stream => { let bytes = 0; for await (const part of stream) bytes += (part as Buffer).length; return bytes; });
    expect(size, 'le fichier entier').toBeGreaterThan(500_000);
});

for (const [what, id] of [['un dessin', STILL], ['un GIF', MOVING]] as const) test(`agrandir ${what}, zoomer, fermer`, async ({ page, site }) => {
    await page.goto(`/clips/${id}`);
    const open = page.getByRole('button', { name: /^Click to zoom/ }).first();
    await expect.poll(() => open.locator('img').first().evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth), 'l\'image est chargée').toBeGreaterThan(100);
    await open.click();
    const view = page.locator('dialog[open]');
    const percent = async () => parseInt(await view.getByRole('button', { name: /^Reset zoom/ }).textContent() ?? '', 10);
    await expect(view.locator('img').first()).toBeVisible();
    await expect.poll(percent).toBe(100);
    await view.getByRole('button', { name: 'Zoom in' }).click();
    await expect.poll(percent).toBeGreaterThan(100);
    await view.getByRole('button', { name: 'Zoom out' }).click();
    await expect.poll(percent).toBe(100);
    await view.getByRole('button', { name: 'Zoom in' }).click();
    await view.getByRole('button', { name: /^Reset zoom/ }).click();
    await expect.poll(percent).toBe(100);
    if (site.phone) await view.getByRole('button', { name: 'Close zoom view' }).click();
    else await page.keyboard.press('Escape');
    await expect(view).toHaveCount(0);
});
