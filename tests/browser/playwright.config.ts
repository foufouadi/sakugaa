import { defineConfig, devices } from '@playwright/test';
import { join } from 'node:path';

const work = join(__dirname, '..', '..', '.test-site');
// Donné par tests/run.ts, qui a démarré le site et trouvé un navigateur.
const browser = JSON.parse(process.env.TEST_BROWSER ?? '{}') as { channel?: string; executablePath?: string };

export default defineConfig({
    testDir: __dirname,
    outputDir: join(work, 'results'),
    fullyParallel: true,
    // Chercher les dessins occupe tout un cœur : au-delà, les essais se gênent.
    workers: '50%',
    // Un essai raté puis réussi cache souvent un vrai défaut : il compte comme raté.
    retries: 0,
    timeout: 60_000,
    expect: { timeout: 10_000 },
    reporter: [[join(__dirname, 'reporter.ts')]],
    use: {
        baseURL: `http://localhost:${process.env.TEST_PORT}`,
        launchOptions: browser,
        screenshot: 'only-on-failure',
        trace: 'off',
        actionTimeout: 10_000,
        permissions: ['clipboard-read', 'clipboard-write'],
    },
    projects: [
        { name: 'ordinateur', testIgnore: /outage/, use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
        // Taille et doigt d'un iPhone, mais le moteur de Chrome : Safari se vérifie sur un vrai téléphone.
        { name: 'téléphone', testIgnore: /outage/, use: { ...devices['iPhone 13'], defaultBrowserType: 'chromium' } },
        // En dernier et seul : une panne met toutes les recherches du site en pause.
        { name: 'panne', testMatch: /outage/, dependencies: ['ordinateur', 'téléphone'], use: { ...devices['Desktop Chrome'] } },
    ],
});
