/** Assemble le Worker comme pour une mise en ligne, sans rien envoyer et sans relire Sakugabooru. */
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { bin, run } from '../steps';
import { BUNDLE, ROOT } from './server';

export async function buildSite(): Promise<{ ok: boolean; output: string }> {
    for (const folder of [join(ROOT, '.open-next'), BUNDLE]) rmSync(folder, { recursive: true, force: true });
    const env = { NEXT_PRIVATE_STANDALONE: 'true', NEXT_PRIVATE_OUTPUT_TRACE_ROOT: ROOT, NEXT_TELEMETRY_DISABLED: '1', WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true', NODE_ENV: 'production' };
    const commands = [
        [bin('next'), 'build'],
        [bin('@opennextjs/cloudflare', 'opennextjs-cloudflare'), 'build', '--skipNextBuild'],
        // « --dry-run » fabrique les fichiers et s'arrête là : rien n'est mis en ligne. Ne jamais l'enlever.
        [bin('wrangler'), 'deploy', '--dry-run', '--outdir', BUNDLE],
    ];
    let output = '';
    for (const command of commands) {
        const step = await run(command, env);
        output += step.output;
        if (!step.ok) return { ok: false, output };
    }
    return { ok: true, output };
}
