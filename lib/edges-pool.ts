import { solve, type Answer, type Job } from '@/lib/edges-solve';

const MAX_WORKERS = 6;

/**
 * Plusieurs calculs en même temps, un par cœur, en laissant un cœur à la page.
 * Si le navigateur refuse, tout se fait dans la page, plus lentement.
 */
export function createPool(signal: AbortSignal) {
    const size = Math.max(1, Math.min(MAX_WORKERS, (navigator.hardwareConcurrency || 2) - 1));
    const idle: Worker[] = [];
    const all: Worker[] = [];
    const queue: (() => void)[] = [];
    let broken = false;

    const close = () => {
        all.forEach(worker => worker.terminate());
        queue.splice(0).forEach(wake => wake());
    };
    signal.addEventListener('abort', close, { once: true });

    const borrow = async (): Promise<Worker | null> => {
        while (!broken && !signal.aborted) {
            const free = idle.pop();
            if (free) return free;
            if (all.length < size) {
                try {
                    const worker = new Worker(new URL('./edges-worker.ts', import.meta.url), { type: 'module' });
                    all.push(worker);
                    return worker;
                } catch {
                    broken = true;
                    break;
                }
            }
            await new Promise<void>(resolve => queue.push(resolve));
        }
        return null;
    };
    const ask = (worker: Worker, job: Job) => new Promise<Answer | null>(resolve => {
        const stopped = () => resolve(null);
        signal.addEventListener('abort', stopped, { once: true });
        worker.onmessage = ({ data }: MessageEvent<Answer>) => { signal.removeEventListener('abort', stopped); resolve(data); };
        worker.onerror = () => { signal.removeEventListener('abort', stopped); broken = true; resolve(null); };
        try {
            // Une image de vidéo part sans être recopiée ; la page garde la sienne, au cas où ce calcul échouerait.
            const sent = 'frame' in job ? { ...job, frame: job.frame.clone() } : job;
            worker.postMessage(sent, 'frame' in sent ? [sent.frame] : []);
        } catch {
            broken = true;
            resolve(null);
        }
    });

    const run = async <J extends Job>(job: J): Promise<Answer<J>> => {
        const worker = await borrow();
        const answer = worker && await ask(worker, job);
        if (worker && answer) idle.push(worker);
        if (broken) queue.splice(0).forEach(wake => wake()); else queue.shift()?.();
        signal.throwIfAborted();
        if (answer) return answer as Answer<J>;
        await new Promise(resolve => setTimeout(resolve));
        return solve(job) as Answer<J>;
    };
    return { run, close: () => { signal.removeEventListener('abort', close); close(); } };
}
