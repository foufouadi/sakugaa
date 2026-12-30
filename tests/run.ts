/**
 * À lancer avant de pousser : npm test
 *
 *   npm test                  tout
 *   npm test -- --quick       sans le navigateur
 *   npm test -- --only=nom    seulement les essais du navigateur dont le titre contient ce mot
 *   npm test -- --built       reprend le site assemblé la dernière fois
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type LaunchOptions } from '@playwright/test';
import { bin, run, tsx, type Step } from './steps';
import { buildSite } from './site/build';
import { BUNDLE, startSite } from './site/server';

const args = process.argv.slice(2);
const only = args.find(arg => arg.startsWith('--only='))?.slice(7);
const results: { name: string; ok: boolean }[] = [];

async function step(name: string, work: () => Promise<Step>, details = true): Promise<boolean> {
    const start = Date.now();
    const { ok, output } = await work().catch((error: unknown): Step => ({ ok: false, output: String(error instanceof Error ? error.stack : error) }));
    console.log(`${ok ? '✓' : '✗'} ${name}  ${((Date.now() - start) / 1000).toFixed(0)} s`);
    // Des règles, seulement celles qui ne passent pas.
    if (!ok && details) console.log(output.slice(Math.max(0, output.indexOf('✖ failing tests'))).trimEnd().split('\n').slice(-80).map(line => `   ${line}`).join('\n'));
    results.push({ name, ok });
    return ok;
}

/** Celui de Playwright s'il est installé, sinon Chrome ou Edge. */
async function findBrowser(): Promise<LaunchOptions> {
    const choices: LaunchOptions[] = [{}, { channel: 'chrome' }, { channel: 'msedge' }, { executablePath: '/opt/pw-browsers/chromium' }];
    for (const choice of choices) {
        const path = choice.executablePath ?? (choice.channel ? undefined : chromium.executablePath());
        if (path && !existsSync(path)) continue;
        const browser = await chromium.launch(choice).catch(() => null);
        if (!browser) continue;
        await browser.close();
        return choice;
    }
    throw new Error('Aucun navigateur trouvé. Installe Chrome, ou lance : npx playwright install chromium');
}

async function browserTests() {
    const [browser, built] = await Promise.all([findBrowser().catch((error: Error) => error), args.includes('--built') && existsSync(BUNDLE) ? true : step('Le site se construit', buildSite)]);
    if (!built) return;
    if (browser instanceof Error) return void await step('Navigateur', () => Promise.reject(browser));
    const site = await startSite();
    console.log(`\nEssais dans le navigateur, sur une copie locale du site (http://localhost:${site.port})`);
    const command = [bin('@playwright/test', 'playwright'), 'test', '--config', join(__dirname, 'browser', 'playwright.config.ts'), ...(only ? ['--grep', only, '--no-deps'] : [])];
    await step('Comparateur, lecteur et boutons', () => run(command, { TEST_PORT: String(site.port), TEST_TOOLS: String(site.tools), TEST_BROWSER: JSON.stringify(browser) }, true), false);
    if (results.some(({ ok }) => !ok)) console.log(`   Messages du site pendant les essais : ${join('.test-site', 'site.log')}`);
    await site.stop();
}

async function main() {
    const [major = 0, minor = 0] = process.versions.node.split('.').map(Number);
    if (major < 22 || (major === 22 && minor < 13)) throw new Error(`Node ${process.versions.node} est trop ancien pour les tests : il faut au moins la version 22.13.`);
    const start = Date.now();
    if (!only) {
        await Promise.all([
            step('Types', async () => { const site = await run([bin('typescript', 'tsc'), '--noEmit']); return site.ok ? run([bin('typescript', 'tsc'), '--noEmit', '-p', 'tests']) : site; }),
            step('Style du code', () => run([bin('eslint')])),
            step('Règles : calages, favoris, limites, pannes', () => run(['--import', 'tsx', '--test-reporter=spec', '--no-warnings', join('tests', 'logic', 'all.ts')])),
            step('Recherche : aucune régression', () => run([tsx(), join('tests', 'search', 'check.ts')])),
        ]);
    }
    if (!args.includes('--quick')) await browserTests();
    const failed = results.filter(({ ok }) => !ok);
    console.log(failed.length ? `\n✗ Ne pousse pas encore. À corriger : ${failed.map(({ name }) => name).join(', ')}.` : `\n✓ ${args.includes('--quick') || only ? 'Cette partie est bonne. Avant de pousser, lance tout : npm test' : 'Tout est bon, tu peux pousser.'} (${Math.round((Date.now() - start) / 1000)} s)`);
    process.exit(failed.length ? 1 : 0);
}
main().catch((error: Error) => { console.error(`\n✗ ${error.message}`); process.exit(1); });
