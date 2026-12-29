"use client";

import { useEffect, useRef, type MouseEvent, type ReactNode } from "react";
import { track } from "@/lib/track";

/** Compte qui a vu le grand plan de l'accueil, et ce qu'on y touche, une fois chacun par page ouverte (voir /admin). */
export function ShowcaseCount({ className, children }: { className: string; children: ReactNode }) {
    const ref = useRef<HTMLDivElement>(null);
    const counted = useRef(new Set<string>());

    useEffect(() => {
        const screen = ref.current?.querySelector('[role=tabpanel]');
        if (!screen) return;
        const observer = new IntersectionObserver(([entry]) => {
            if (!entry?.isIntersecting) return;
            observer.disconnect();
            track('showcase-seen');
        }, { threshold: 0.5 });
        observer.observe(screen);
        return () => observer.disconnect();
    }, []);

    const onClick = ({ target }: MouseEvent) => {
        const touched = target as HTMLElement;
        // La fenêtre de comparaison s'ouvre ici, mais ne fait plus partie du bloc.
        if (touched.closest('dialog')) return;
        const what = touched.closest('[role=tab]')?.textContent?.trim()
            || touched.closest<HTMLElement>('[data-count]')?.dataset.count
            || (touched.closest('[role=tabpanel]') ? 'player' : '');
        if (!what || counted.current.has(what)) return;
        counted.current.add(what);
        track('showcase', what);
    };

    return <div ref={ref} onClickCapture={onClick} className={className}>{children}</div>;
}
