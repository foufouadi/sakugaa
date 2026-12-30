/**
 * Le comparateur. Les vidéos d'essai sont inventées : on sait donc quel dessin va avec chaque image (poses.json).
 * « finished » a trois plans ; « drawings » commence par une page vide, et n'a pas le deuxième plan.
 */
import type { Locator, Page } from '@playwright/test';
import { fixture } from '../site/booru';
import { expect, FRAME, slide, test } from './site';

const { first, last, cut, before } = JSON.parse(fixture('poses.json').toString()) as { first: number[]; last: number[]; cut: number; before: number };
/** Pose montrée par une image de l'animation, par un dessin ; null s'il n'y en a pas. */
const poseOfFrame = (n: number) => (n < first.length ? `1:${first[n]}` : n >= first.length + cut ? `3:${last[n - first.length - cut]}` : null);
const poseOfDrawing = (n: number) => (n < before ? null : n < before + first.length ? `1:${first[n - before]}` : `3:${last[n - before - first.length]}`);

class Comparator {
    readonly dialog: Locator;
    readonly both: Locator;
    readonly tool: Locator;
    constructor(readonly page: Page) {
        this.dialog = page.locator('dialog[aria-label="Compare versions"]');
        this.both = page.getByRole('group', { name: 'Both videos' });
        this.tool = page.getByRole('group', { name: 'Fix the sync' });
    }
    async open(id: number) {
        await this.page.goto(`/clips/${id}?compare=1`);
        await this.ready();
    }
    async ready() {
        await expect(this.both).toBeVisible({ timeout: 45_000 });
        await expect.poll(() => this.counts().then(([a]) => a)).toMatch(/^Frame \d+ \/ \d+$/);
    }
    counts = () => this.dialog.locator('h3 span.tabular-nums').allTextContents();
    /** Images affichées à gauche et à droite, comptées à partir de zéro ; null quand il n'y a rien. */
    async frames() {
        const [left = null, right = null] = (await this.counts()).map(text => (/Frame (\d+)/.test(text) ? Number(/Frame (\d+)/.exec(text)![1]) - 1 : null));
        return { left, right };
    }
    async goTo(frame: number) {
        await slide(this.page.getByLabel('Position in both videos'), (frame + 0.5) * FRAME);
        await expect.poll(async () => (await this.frames()).left, `aller à l'image ${frame + 1}`).toBe(frame);
        await this.page.waitForTimeout(60);
        return this.frames();
    }
    button = (name: string) => this.dialog.getByRole('button', { name, exact: true });
    /** Il ne se passe rien d'anormal : les deux vidéos entières, au-dessus des commandes. */
    async bothVisible() {
        return this.dialog.evaluate(dialog => {
            const bar = dialog.querySelector('[role=group][aria-label="Both videos"]')!.getBoundingClientRect();
            const screens = [...dialog.querySelectorAll('section canvas, section video')].map(one => one.getBoundingClientRect()).filter(box => box.width > 0);
            return screens.length > 0 && screens.every(box => box.top >= -1 && box.bottom <= bar.top + 1 && box.left >= -1 && box.right <= innerWidth + 1);
        });
    }
}

test('chaque image a le bon dessin, et rien là où il n\'y en a pas', async ({ page, site }) => {
    const compare = new Comparator(page);
    await compare.open(site.shot('compare'));
    const wrong: string[] = [];
    let seen = 0;
    for (let frame = 2; frame < first.length + cut + last.length - 2; frame += 5) {
        const shownThere = await compare.goTo(frame).catch(() => null);
        if (!shownThere) { wrong.push(`image ${frame + 1} : impossible à atteindre`); break; }
        const { right } = shownThere;
        const [wanted, shown] = [poseOfFrame(frame), right === null ? null : poseOfDrawing(right)];
        seen++;
        if (wanted !== shown) wrong.push(`image ${frame + 1} : pose ${shown ?? 'aucune'} au lieu de ${wanted ?? 'aucune'}`);
    }
    expect(wrong, `sur ${seen} images`).toEqual([]);
});

test('les deux vidéos avancent ensemble : lecture, image par image, vitesse, début, clavier', async ({ page, site }) => {
    const compare = new Comparator(page);
    await compare.open(site.shot('buttons'));
    const together = async (what: string) => {
        const { left, right } = await compare.frames();
        expect(right === null ? null : poseOfDrawing(right), `${what}, image ${left! + 1}`).toBe(poseOfFrame(left!));
    };
    expect(await compare.bothVisible(), 'les deux vidéos entières à l\'écran').toBe(true);
    await compare.goTo(20);
    await compare.both.getByRole('button', { name: 'Next frame on both' }).click();
    await expect.poll(async () => (await compare.frames()).left).toBe(21);
    await compare.both.getByRole('button', { name: 'Previous frame on both' }).click();
    await expect.poll(async () => (await compare.frames()).left).toBe(20);
    await together('après une image');

    await compare.both.getByRole('button', { name: '0.5×' }).click();
    await expect(compare.both.getByRole('button', { name: '0.5×' })).toHaveAttribute('aria-pressed', 'true');
    await compare.both.getByRole('button', { name: 'Play both' }).click();
    await page.waitForTimeout(900);
    await compare.both.getByRole('button', { name: 'Pause both' }).click();
    await page.waitForTimeout(300);
    const { left } = await compare.frames();
    expect(left! > 23 && left! < 45, `au ralenti, environ onze images en une seconde (${left! - 20})`).toBe(true);
    await together('après la lecture');

    await compare.both.getByRole('button', { name: 'Back to the start' }).click();
    await expect.poll(async () => (await compare.frames()).left, 'retour au début').toBeLessThan(12);
    if (!site.phone) {
        await compare.goTo(40);
        await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
        await page.keyboard.press('ArrowRight');
        await expect.poll(async () => (await compare.frames()).left, 'flèche du clavier').toBe(41);
        const playing = compare.both.getByRole('button', { name: 'Pause both' });
        if (await playing.count()) await playing.click();
        await page.keyboard.press('Space');
        await expect(playing, 'barre d\'espace').toBeVisible();
    }
});

test('« One screen », « Switch », autre version, puis fermer', async ({ page, site }) => {
    const compare = new Comparator(page);
    await compare.open(site.shot('buttons'));
    await compare.button('One screen').click();
    await expect(compare.button('One screen')).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => compare.bothVisible(), 'l\'écran entier').toBe(true);
    const cut = page.locator('input[aria-label^="Reveal"]');
    await compare.button('Switch').click();
    await expect.poll(() => cut.inputValue()).toMatch(/^(0|100)$/);
    const side = await cut.inputValue();
    await compare.button('Switch').click();
    await expect.poll(() => cut.inputValue(), 'l\'autre côté').toBe(side === '0' ? '100' : '0');
    await compare.button('Side by side').click();
    await expect(cut).toHaveCount(0);

    const other = compare.dialog.locator('ul button[aria-pressed="false"]:visible').first();
    await other.click();
    await expect(compare.dialog.locator('ul button[aria-pressed="true"]:visible').first()).toBeVisible();
    await expect(compare.dialog.getByRole('status').filter({ hasText: 'No sure match' }), 'des dessins sans rapport ne sont pas calés au hasard').toBeVisible({ timeout: 45_000 });
    await compare.button('Close').click();
    await expect(compare.dialog).toBeHidden();
});

test('deux vidéos sans rapport : le site dit qu\'il n\'est pas sûr', async ({ page, site }) => {
    await page.goto(`/clips/${site.shot('unrelated')}?compare=1`);
    await expect(page.getByRole('status').filter({ hasText: 'No sure match' })).toBeVisible({ timeout: 45_000 });
});

test('la réponse « Yes » part, et le calage sert à la personne suivante sans rien recalculer', async ({ page, site }) => {
    const compare = new Comparator(page);
    const id = site.shot('answers');
    await compare.open(id);
    await expect(compare.dialog.getByText('Do both sides line up?')).toBeVisible();
    await compare.button('Yes').click();
    await expect(compare.dialog.getByText('Thanks!')).toBeVisible();
    expect(await site.sql(`SELECT good FROM match_feedback WHERE left_id = ${id}`)).toEqual([{ good: 1 }]);

    const next = await site.someoneElse();
    const sent: string[] = [];
    next.on('request', request => { if (request.method() === 'POST' && new URL(request.url()).pathname === '/api/match') sent.push(request.url()); });
    const theirs = new Comparator(next);
    await theirs.open(id);
    const { right } = await theirs.goTo(30);
    expect(poseOfDrawing(right!)).toBe(poseOfFrame(30));
    expect(sent, 'aucun nouveau calcul').toEqual([]);
});

/** Un calage faux, comme si une ancienne recherche s'était trompée : le dessin a une seconde de retard. */
async function keepWrongMatch(page: Page, id: number) {
    const [a, b] = [id, id + 1].map(one => one.toString(16).padStart(32, '0'));
    const pieces = [{ from: 0, to: first.length * FRAME, offset: (before - 8) * FRAME }, { from: (first.length + cut) * FRAME, to: (first.length + cut + last.length) * FRAME, offset: (before - cut) * FRAME }];
    const { origin } = new URL(page.url());
    const answer = await page.request.post('/api/match', { headers: { origin, 'cf-connecting-ip': '192.0.2.50' }, data: { pair: `${a}-${b}`, clips: [id, id + 1], result: { pieces, fps: [1 / FRAME, 1 / FRAME] } } });
    expect(answer.status()).toBe(200);
}
const fixesOf = (id: number) => `SELECT COUNT(*) AS n FROM match_fixes f JOIN matches m ON m.pair = f.pair WHERE m.left_id = ${id}`;

/** « No », puis l'image et le bon dessin choisis à la main, jusqu'à ce que le reste du plan suive. */
async function correct(compare: Comparator, frame: number) {
    await compare.button('No').click();
    await compare.button('Fix it myself').click();
    await expect(compare.tool).toBeVisible();
    const bar = compare.tool.getByRole('slider').first();
    await expect(async () => {
        await slide(bar, frame + 1);
        await expect.poll(async () => (await compare.frames()).left, { timeout: 1500 }).toBe(frame);
    }, 'aller à l\'image fausse').toPass({ timeout: 20_000 });
    await compare.dialog.getByRole('button', { name: 'Find its drawing' }).first().click();
    const drawing = before + frame;
    await expect(async () => {
        await slide(bar, drawing + 1);
        await expect.poll(async () => (await compare.frames()).right, { timeout: 1500 }).toBe(drawing);
    }, 'aller au bon dessin').toPass({ timeout: 20_000 });
    await compare.tool.getByRole('button', { name: 'Done' }).click();
    await expect(compare.tool.getByRole('button', { name: 'Send it' })).toHaveAttribute('aria-disabled', 'false', { timeout: 40_000 });
}

test('un visiteur corrige une image : tout le plan suit, et la correction est proposée au suivant', async ({ page, site }) => {
    const id = site.shot('fix');
    await page.goto('/about');
    await keepWrongMatch(page, id);
    const compare = new Comparator(page);
    await compare.open(id);
    expect(poseOfDrawing((await compare.goTo(40)).right!), 'le calage de départ est bien faux').not.toBe(poseOfFrame(40));
    await correct(compare, 40);
    expect(await site.sql(fixesOf(id)), 'rien ne part avant « Send it »').toEqual([{ n: 0 }]);
    await compare.tool.getByRole('button', { name: 'Send it' }).click();
    await expect(compare.dialog.getByText('Fixed for you, thanks!')).toBeVisible();
    expect(await site.sql(fixesOf(id))).toEqual([{ n: 1 }]);

    const next = await site.someoneElse();
    const theirs = new Comparator(next);
    await theirs.open(id);
    await expect(theirs.dialog.getByText('Fixed by a visitor. Does it line up?')).toBeVisible();
    for (const frame of [12, 40, 70]) expect(poseOfDrawing((await theirs.goTo(frame)).right!), `image ${frame + 1}, juste pour la personne suivante`).toBe(poseOfFrame(frame));
});

test('annuler une correction : rien ne part', async ({ page, site }) => {
    const id = site.shot('cancel');
    await page.goto('/about');
    await keepWrongMatch(page, id);
    const compare = new Comparator(page);
    await compare.open(id);
    await correct(compare, 40);
    await page.keyboard.press('Escape');
    expect(await site.sql(fixesOf(id))).toEqual([{ n: 0 }]);
});

test('« Download both » fabrique une vidéo lisible avec les deux côtés', async ({ page, site }) => {
    const compare = new Comparator(page);
    await compare.open(site.shot('download'));
    await compare.button('Download both').click();
    const video = page.locator('dialog[aria-label="Comparison video"] video');
    await expect(video).toBeVisible({ timeout: 45_000 });
    const made = await video.evaluate(async (one: HTMLVideoElement) => {
        if (one.readyState < 2) await new Promise(done => one.addEventListener('loadeddata', done, { once: true }));
        one.pause();
        one.currentTime = one.duration / 4;
        await new Promise(done => one.addEventListener('seeked', done, { once: true }));
        const canvas = Object.assign(document.createElement('canvas'), { width: 64, height: 64 });
        const pen = canvas.getContext('2d')!;
        pen.drawImage(one, 0, 0, 64, 64);
        const { data } = pen.getImageData(0, 0, 64, 64);
        return { seconds: one.duration, colors: new Set(Array.from({ length: 4096 }, (_, i) => `${data[i * 4]! >> 5},${data[i * 4 + 1]! >> 5},${data[i * 4 + 2]! >> 5}`)).size };
    });
    expect(made.seconds).toBeGreaterThan(3);
    expect(made.colors, 'une vraie image, pas un écran noir').toBeGreaterThan(8);
    await page.getByRole('button', { name: 'Close the video' }).click();
    await expect(video).toBeHidden();
});
