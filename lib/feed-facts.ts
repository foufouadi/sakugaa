import { useEffect, useState, useSyncExternalStore } from 'react';
import type { ClipFacts } from '@/lib/feed';

/** Ce que la liste ne dit pas d'un clip : ses tags, sa source et ses autres étapes. « after » : rien n'est demandé pour un clip passé plus vite que ça. */
export function useFacts(clipId: number, wanted = true, after = 0): ClipFacts | null {
    const [facts, setFacts] = useState<ClipFacts | null>(null);
    const needed = wanted && !facts;
    useEffect(() => {
        if (!needed) return;
        const stop = new AbortController();
        const timer = setTimeout(() => {
            fetch(`/api/feed/${clipId}`, { signal: stop.signal }).then(response => (response.ok ? response.json() as Promise<ClipFacts> : null)).then(setFacts, () => {});
        }, after);
        return () => {
            clearTimeout(timer);
            stop.abort();
        };
    }, [clipId, needed, after]);
    return facts;
}

const TALL = '(orientation: portrait)';
const onTurn = (change: () => void) => {
    const query = window.matchMedia(TALL);
    query.addEventListener('change', change);
    return () => query.removeEventListener('change', change);
};
/** Écran plus haut que large : la vidéo y laisse de la place dessous. */
export const useTall = () => useSyncExternalStore(onTurn, () => window.matchMedia(TALL).matches, () => false);
