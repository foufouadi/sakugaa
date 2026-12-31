"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, type MouseEvent, type ReactNode } from "react";
import { HoverLink } from "@/components/hover-link";
import { PendingLabel } from "@/components/link-pending";
import { pageKey } from "@/lib/page-key";
import { findSpot, parseLists, rememberList, useSavedLists, type ClipList } from "@/lib/clip-list";

const LINK = 'a[href^="/clips/"]';
const idOf = (link: Element) => Number(link.getAttribute('href')?.match(/^\/clips\/(\d+)$/)?.[1]);

/** Grille de clips : ouvrir l'un d'eux retient les autres, dans l'ordre affiché. « paged » : la liste continue sur la page suivante. */
export function ClipListArea({ paged, className, children }: { paged: boolean; className: string; children: ReactNode }) {
    const remember = (event: MouseEvent<HTMLDivElement>) => {
        if (!(event.target as Element).closest(LINK)) return;
        const clips = [...event.currentTarget.querySelectorAll(LINK)].map(link => ({ id: idOf(link), label: link.querySelector('h3')?.textContent ?? '' })).filter(({ id }) => id);
        const more = paged ? document.querySelector('nav[aria-label="Pagination"] a[rel="next"]')?.getAttribute('href') : null;
        rememberList({ clips, ...(more && { more }) });
    };
    return <div className={className} onClickCapture={remember}>{children}</div>;
}

const button = "btn-smooth inline-flex h-10 items-center justify-center rounded-full border border-border bg-surface-muted text-sm font-medium text-foreground touch-manipulation hover:border-white/35";
const off = "inline-flex h-10 w-10 items-center justify-center rounded-full border border-border text-muted-foreground opacity-40";

/**
 * Précédent et suivant dans la liste d'où l'on vient. Ils remplacent le clip dans l'historique : « retour » ramène à la liste.
 * Arrivé directement sur ce clip, de Google par exemple, il n'y a pas de liste : ce sont les suggestions (« others ») qui en font une.
 */
export function ClipListNav({ clipId, label, others }: { clipId: number; label: string; others: ClipList['clips'] }) {
    const router = useRouter();
    const saved = useSavedLists();
    const spot = useMemo(() => findSpot(parseLists(saved), clipId), [saved, clipId]);
    const previous = spot?.previous && `/clips/${spot.previous.id}`;
    const first = spot ? undefined : others[0];
    const next = spot?.next && `/clips/${spot.next.id}`;
    const start = useCallback(() => rememberList({ clips: [{ id: clipId, label }, ...others] }), [clipId, label, others]);

    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            const to = { n: next, p: previous }[pageKey(event) ?? ''];
            if (to) router.replace(to);
            else if (first && pageKey(event) === 'n') {
                start();
                router.push(`/clips/${first.id}`);
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [router, previous, next, first, start]);

    if (first) {
        return <HoverLink href={`/clips/${first.id}`} onClick={start} title={`Next clip, ${first.label} (n)`} className={`${button} gap-1 pl-4 pr-2.5 whitespace-nowrap`}><PendingLabel>Next clip <ChevronRight size={18} aria-hidden="true" /></PendingLabel></HoverLink>;
    }
    if (!spot) return null;
    return (
        <nav aria-label="Clips in this list" className="flex items-center gap-2">
            {previous
                ? <HoverLink href={previous} replace rel="nofollow" aria-label={`Previous clip, ${spot.previous!.label}`} title={`Previous clip, ${spot.previous!.label} (p)`} className={`${button} w-10`}><PendingLabel><ChevronLeft size={20} aria-hidden="true" /></PendingLabel></HoverLink>
                : <span className={off} aria-hidden="true"><ChevronLeft size={20} /></span>}
            <p className="min-w-14 text-center text-sm tabular-nums text-muted-foreground"><span className="sr-only">Clip </span><span className="text-foreground">{spot.at + 1}</span> / {spot.count}</p>
            {next
                ? <HoverLink href={next} replace rel="nofollow" aria-label={`Next clip, ${spot.next!.label}`} title={`Next clip, ${spot.next!.label} (n)`} className={`${button} w-10`}><PendingLabel><ChevronRight size={20} aria-hidden="true" /></PendingLabel></HoverLink>
                : spot.more
                    ? <HoverLink href={spot.more} rel="nofollow" className={`${button} gap-1 pl-4 pr-2.5 whitespace-nowrap`}><PendingLabel>Next page <ChevronRight size={18} aria-hidden="true" /></PendingLabel></HoverLink>
                    : <span className={off} aria-hidden="true"><ChevronRight size={20} /></span>}
        </nav>
    );
}
