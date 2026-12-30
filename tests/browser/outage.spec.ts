import { expect, test } from './site';

test('Sakugabooru en panne : le site le dit, et repart après', async ({ page, site }) => {
    // Ce que le navigateur note quand une page n'a pas pu être faite.
    site.allow(/status of 50[03]|React error #441|Server Components/);
    await page.goto('/animations?search=site_down');
    await expect(page.locator('h1')).toHaveText('The clips could not be loaded');
    await expect(page.getByRole('button', { name: /try again/i })).toBeVisible();
    await page.getByRole('link', { name: 'Home', exact: true }).last().click();
    await expect(page).toHaveURL('/');
    await expect(page.locator('main h1')).toBeVisible();
});
