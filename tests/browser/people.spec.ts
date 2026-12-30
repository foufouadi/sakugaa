/** Ce que font les visiteurs, avec ou sans compte, et ce que fait le propriétaire. */
import type { Locator, Page } from '@playwright/test';
import { join } from 'node:path';
import { expect, test } from './site';

const favorites = (page: Page) => page.evaluate(() => fetch('/api/favorites').then(answer => answer.json()) as Promise<{ clips: unknown[] }>);
const comment = (page: Page, text: string) => page.locator('[id^=comment-]').filter({ hasText: text });
const confirm = (page: Page, name: string) => page.locator('dialog[open]').getByRole('button', { name, exact: true }).click();

test('favoris sans compte : gardés dans le navigateur, retirés partout', async ({ page, context }) => {
    await page.goto('/animations');
    const hearts = (tab: Page) => tab.locator('main button[aria-label^="Favorite:"]');
    const pressed = (tab: Page) => hearts(tab).evaluateAll(all => all.flatMap(one => (one.getAttribute('aria-pressed') === 'true' ? [one.getAttribute('aria-label')] : [])));
    await expect(hearts(page).first()).toBeVisible();
    const names = await hearts(page).evaluateAll(all => [0, 2, 5].map(i => all[i]!.getAttribute('aria-label')));
    for (const i of [0, 2, 5]) await hearts(page).nth(i).click();
    await expect.poll(() => pressed(page)).toEqual(names);
    await page.reload();
    await expect.poll(() => pressed(page), 'après rechargement').toEqual(names);
    const other = await context.newPage();
    await other.goto('/favorites');
    await expect(hearts(other)).toHaveCount(3);
    for (let left = 3; left > 0; left--) {
        await hearts(other).first().click();
        await expect.poll(async () => (await pressed(page)).length, 'l\'autre onglet suit').toBe(left - 1);
    }
});

test('favoris et « j\'aime » avec un compte', async ({ page, site }) => {
    const id = site.shot('shared');
    await site.signIn('visitor');
    await page.goto(`/clips/${id}`);
    const { length } = (await favorites(page)).clips;
    const heart = page.locator('main button[aria-label^="Favorite"], main button:has-text("Favorite")').first();
    await heart.click();
    await expect.poll(async () => (await favorites(page)).clips.length, 'gardé dans le compte').toBe(length + 1);
    await heart.click();
    await expect.poll(async () => (await favorites(page)).clips.length, 'puis retiré').toBe(length);

    const like = page.locator('main button', { hasText: /^Like/ }).first();
    const likes = async () => Number((await site.sql(`SELECT COUNT(*) AS n FROM clip_likes WHERE clip_id = ${id}`))[0]!.n);
    await like.click();
    await expect.poll(likes).toBe(1);
    await expect(like).toHaveAttribute('aria-pressed', 'true');
    await like.click();
    await expect.poll(likes).toBe(0);
});

test('commentaires : écrire, répondre, signaler, supprimer', async ({ page, site }) => {
    const id = site.shot('shared');
    await site.signIn('visitor');
    const talk = async (tab: Page) => { await tab.goto(`/clips/${id}`); await tab.locator('#comments-title').scrollIntoViewIfNeeded(); };
    await talk(page);
    const text = 'Nice <b>timing</b> on this one';
    await page.getByLabel('Your comment').fill(text);
    await page.getByRole('button', { name: 'Post', exact: true }).click();
    await expect(comment(page, text), 'écrit tel quel, sans devenir du code').toBeVisible();
    await expect(page.getByLabel('Your comment')).toHaveValue('');

    const admin = await site.someoneElse();
    await admin.context().addCookies((await page.context().cookies()).map(cookie => (cookie.name === '__Host-session' ? { ...cookie, value: 'admin-token' } : cookie)));
    await talk(admin);
    await comment(admin, text).getByRole('button', { name: 'Reply', exact: true }).click();
    const reply = admin.getByLabel(/^Reply to /);
    await expect(reply, 'le nom est déjà écrit').toHaveValue('@visitor_test ');
    await reply.pressSequentially('thank you');
    await admin.getByRole('button', { name: 'Reply', exact: true }).last().click();
    await expect(comment(admin, '@visitor_test thank you').last()).toBeVisible();

    await talk(page);
    await comment(page, 'thank you').last().getByRole('button', { name: 'Report', exact: true }).click();
    await page.locator('[id^=comment-] span.flex button').first().click();
    await expect(page.getByText('Reported. Thank you.')).toBeVisible();
    await comment(page, text).first().getByRole('button', { name: 'Delete', exact: true }).first().click();
    await confirm(page, 'Delete');
    await expect(page.getByText(text)).toHaveCount(0);
    await expect(page.getByText('@visitor_test thank you'), 'la réponse des autres reste').toBeVisible();
});

test('écrire au propriétaire : le message arrive', async ({ page, site }) => {
    const text = `Hello from the tests (${site.phone ? 'phone' : 'computer'})`;
    await page.goto('/contact');
    await page.getByLabel('Your message').fill(text);
    await page.getByLabel('Your email, if you want a reply').fill('someone@example.com');
    await page.locator('form button[type=submit]').click();
    await expect(page.getByText('Got it, thanks!')).toBeVisible();
    const mails = (await site.mails()).filter(mail => mail.text.includes(text));
    expect(mails.map(({ to, replyTo }) => ({ to, replyTo }))).toEqual([{ to: 'owner@example.com', replyTo: 'someone@example.com' }]);
});

test('proposer une vidéo : cachée tant que le propriétaire n\'a pas publié, puis retirée', async ({ page, site }) => {
    const title = site.phone ? 'Dandadan' : 'Bleach';
    const admin = await site.someoneElse();
    await admin.goto('/about');
    const origin = new URL(admin.url()).origin.replace('http:', 'https:');
    await admin.context().addCookies([['__Host-session', 'admin-token'], ['signed_in', '1']].map(([name, value]) => ({ name: name!, value: value!, url: origin, secure: true })));
    await admin.goto('/admin#clips');
    await admin.getByRole('button', { name: 'Tout le monde' }).click();
    await expect(admin.getByRole('button', { name: 'Tout le monde' })).toHaveAttribute('aria-pressed', 'true');

    await site.signIn('visitor');
    await page.goto('/posts/new');
    // Chaque essai a son propre fichier : le site refuse deux fois la même vidéo.
    await page.locator('input[type=file]').setInputFiles(join(__dirname, '..', 'fixtures', site.phone ? 'other.mp4' : 'finished.mp4'));
    await expect(page.locator('main video').first()).toBeVisible({ timeout: 30_000 });
    await page.getByLabel('Anime', { exact: true }).fill(title);
    await expect(page.getByRole('option').first(), 'des noms sont proposés').toBeVisible();
    await page.keyboard.press('Escape');
    await page.getByLabel(/^I don't know who animated it/).check();
    await page.getByText('From the anime itself').click();
    await page.locator('#post-source').fill('Season 1, episode 1');
    await page.getByLabel(/I've read the/).check();
    await page.getByRole('button', { name: 'Send for approval' }).click();
    await expect(page.getByText('Thank you! I got your clip.')).toBeVisible({ timeout: 30_000 });
    const [post] = await site.sql(`SELECT id, status FROM posts WHERE title = '${title}' ORDER BY id DESC LIMIT 1`);
    expect(post!.status).not.toBe('published');
    const visitor = await site.someoneElse();
    site.allow(/status of 404/);
    expect((await visitor.goto(`/clips/${post!.id}`))?.status(), 'personne d\'autre ne la voit').toBe(404);

    const mine = (list: Locator) => list.filter({ has: admin.getByRole('button', { name: `Regarder ${title}` }) }).first();
    await admin.reload();
    await mine(admin.locator('li')).getByRole('button', { name: 'Publier' }).click();
    await expect.poll(async () => (await site.sql(`SELECT status FROM posts WHERE id = ${post!.id}`))[0]!.status).toBe('published');
    await expect.poll(async () => (await visitor.goto(`/clips/${post!.id}`))?.status(), { message: 'en ligne pour tout le monde', timeout: 20_000 }).toBe(200);
    await expect(visitor.locator('main video').first()).toBeVisible();

    await admin.reload();
    await admin.locator('summary', { hasText: 'publié' }).click();
    const item = mine(admin.locator('li'));
    await item.getByLabel('Raison du retrait').selectOption('quality');
    await item.getByRole('button', { name: 'Retirer', exact: true }).click();
    await expect.poll(async () => (await visitor.goto(`/clips/${post!.id}`))?.status(), { message: 'retirée du site', timeout: 20_000 }).toBe(404);
});
