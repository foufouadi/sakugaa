"use client";

import Link from "next/link";
import { useState, type CSSProperties, type MouseEvent } from "react";
import { PendingLabel } from "@/components/link-pending";

interface Choice {
    label: string;
    href: string;
}

/** Quelques choix côte à côte, avec la même pastille qui glisse que le menu du haut. */
export function SortToggle({ choices, selected, label: name = 'Sort', large = false }: { choices: Choice[]; selected: number; label?: string; large?: boolean }) {
    // La pastille part dès le clic, sans attendre la nouvelle liste.
    const [shown, setShown] = useState(selected);
    const [previous, setPrevious] = useState(selected);
    const [hovered, setHovered] = useState<number | null>(null);
    if (previous !== selected) {
        setPrevious(selected);
        setShown(selected);
    }

    const pick = (event: MouseEvent, index: number) => {
        // Ouvert dans un autre onglet : la page reste comme elle est.
        if (!event.ctrlKey && !event.metaKey && !event.shiftKey) setShown(index);
    };
    const pill = "pointer-events-none absolute top-1 bottom-1 left-1 w-[calc((100%-0.5rem)/var(--choices))] rounded-full motion-reduce:transition-none";

    return (
        <div role="group" aria-label={name} onPointerLeave={() => setHovered(null)} style={{ '--choices': choices.length } as CSSProperties} className="relative grid grid-cols-[repeat(var(--choices),minmax(0,1fr))] p-1 rounded-full bg-surface-muted/95 border border-white/[0.08]">
            <span
                aria-hidden="true"
                style={{ opacity: hovered === null ? 0 : 1, transform: `translateX(${(hovered ?? shown) * 100}%)` }}
                className={`${pill} bg-white/[0.06] transition-[transform,opacity] duration-200 ease-out`}
            />
            <span
                aria-hidden="true"
                style={{ transform: `translateX(${shown * 100}%)` }}
                className={`${pill} bg-[#2C2C38] border border-white/20 shadow-[0_2px_12px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.16)] transition-transform duration-[380ms] ease-[cubic-bezier(0.32,0.72,0,1)]`}
            />
            {choices.map(({ label, href }, index) => (
                <Link
                    key={label}
                    href={href}
                    prefetch={false}
                    scroll={false}
                    {...(name === 'Sort' && { rel: 'nofollow' })}
                    aria-current={selected === index ? "true" : undefined}
                    onPointerEnter={() => setHovered(index)}
                    onClick={event => pick(event, index)}
                    className={`relative z-10 flex justify-center whitespace-nowrap ${large ? 'px-5 py-2 text-sm' : 'px-3.5 py-1 text-xs'} rounded-full active:scale-95 transition-[transform,color] duration-200 ${shown === index ? "text-foreground font-semibold" : "text-foreground/75 font-medium hover:text-foreground"}`}
                >
                    <PendingLabel>{label}</PendingLabel>
                </Link>
            ))}
        </div>
    );
}
