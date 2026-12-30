/** Lancer un programme du projet, pareil sous Windows, Mac et Linux. */
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const ROOT = join(__dirname, '..');

/** Le fichier à lancer d'un outil installé dans node_modules. */
export function bin(name: string, command = name.split('/').pop()!): string {
    const folder = join(ROOT, 'node_modules', name);
    const { bin: list } = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')) as { bin: string | Record<string, string> };
    return join(folder, typeof list === 'string' ? list : list[command]!);
}

export interface Step { ok: boolean; output: string }

/** `live` : le texte s'affiche au fur et à mesure au lieu d'être gardé. */
export function run([file, ...args]: string[], env: Record<string, string> = {}, live = false): Promise<Step> {
    return new Promise(done => {
        const all: NodeJS.ProcessEnv = { ...process.env, ...env };
        // Les essais n'ont besoin d'aucun accès à Cloudflare : même donné par l'ordinateur, il est retiré.
        for (const name of Object.keys(all)) if (/^(CLOUDFLARE|CF)_/.test(name)) delete all[name];
        const child = spawn(process.execPath, [file!, ...args], { cwd: ROOT, env: all, stdio: live ? 'inherit' : ['ignore', 'pipe', 'pipe'] });
        let output = '';
        child.stdout?.on('data', data => { output += data; });
        child.stderr?.on('data', data => { output += data; });
        child.on('error', error => done({ ok: false, output: `${output}\n${error}` }));
        child.on('close', code => done({ ok: code === 0, output }));
    });
}
export const tsx = () => join(dirname(join(ROOT, 'node_modules', 'tsx', 'package.json')), 'dist', 'cli.mjs');
