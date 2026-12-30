import type { FullResult, Reporter, TestCase, TestResult } from '@playwright/test/reporter';
import { relative } from 'node:path';

/** Une ligne par essai, puis ce qui est cassé, en clair. */
export default class FrenchReporter implements Reporter {
    private failed: { test: TestCase; result: TestResult }[] = [];
    private total = 0;

    private name(test: TestCase) {
        const [, project, , ...titles] = test.titlePath();
        return `${titles.join(' › ')} (${project})`;
    }
    onTestEnd(test: TestCase, result: TestResult) {
        if (result.status === 'skipped') return;
        this.total++;
        const ok = result.status === 'passed';
        if (!ok) this.failed.push({ test, result });
        const detail = result.annotations.find(({ type }) => type === 'détail')?.description;
        console.log(`   ${ok ? '✓' : '✗'} ${this.name(test)}${detail ? `, ${detail}` : ''}  ${(result.duration / 1000).toFixed(1)} s`);
    }
    onError(error: { message?: string }) { console.log(`   ✗ ${error.message}`); }
    onEnd(result: FullResult) {
        for (const { test, result: { status, error, attachments } } of this.failed) {
            console.log(`\n   ✗ ${this.name(test)}`);
            if (status === 'timedOut') console.log('     Trop long : arrêté.');
            const text = (error?.message ?? '').replace(/\u001b\[\d+m/g, '');
            console.log(text.split('\n').slice(0, 30).map(line => `     ${line}`).join('\n'));
            if (error?.location) console.log(`     ${relative(process.cwd(), error.location.file)}:${error.location.line}`);
            for (const { name, path } of attachments) if (path && name === 'screenshot') console.log(`     Image de l'écran : ${relative(process.cwd(), path)}`);
        }
        console.log(`\n   ${this.total - this.failed.length} essais réussis sur ${this.total}${result.status === 'interrupted' ? ', arrêté avant la fin' : ''}`);
    }
}
