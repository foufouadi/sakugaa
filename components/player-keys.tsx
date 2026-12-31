"use client";

import { Keyboard } from "lucide-react";
import { useEffect, useRef, useState } from "react";

const KEYS: [string[], string][] = [
    [['Space'], 'Play or pause'],
    [['←', '→'], 'One frame at a time'],
    [['1', '2', '3', '4'], 'Change the speed'],
    [['L'], 'Loop a section'],
    [['F'], 'Full screen'],
];
const PAGE_KEYS: [string[], string][] = [
    [['S'], 'Save this frame'],
    [['D'], 'Download the clip'],
    [['P', 'N'], 'Previous or next clip'],
];

/** Aide du clavier, au-dessus des commandes. Sans souris, il n'y a pas de clavier : le bouton n'est pas montré. */
export function PlayerKeys({ className, inPage }: { className: string; /** Le lecteur de la page : on peut aussi garder une image et changer de clip. */ inPage: boolean }) {
    const [open, setOpen] = useState(false);
    const boxRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!open) return;
        const onPointer = (event: PointerEvent) => { if (!boxRef.current?.contains(event.target as Node)) setOpen(false); };
        const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
        document.addEventListener('pointerdown', onPointer);
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('pointerdown', onPointer);
            document.removeEventListener('keydown', onKey);
        };
    }, [open]);

    return (
        <div ref={boxRef} className="relative hidden pointer-fine:@2xl:block">
            <button type="button" className={`${className} ${open ? 'bg-white/15' : ''}`} aria-expanded={open} aria-label="Keyboard shortcuts" title="Keyboard shortcuts" onClick={() => setOpen(!open)}>
                <Keyboard size={19} aria-hidden="true" />
            </button>
            {open && (
                <dl className="rise absolute bottom-full right-0 z-10 mb-3 w-80 space-y-2.5 rounded-2xl border border-border bg-card p-5 text-sm shadow-2xl">
                    {[...KEYS, ...(inPage ? PAGE_KEYS : [])].map(([keys, text]) => (
                        <div key={text} className="flex items-center justify-between gap-4">
                            <dt className="flex gap-1">
                                {keys.map(key => <kbd key={key} className="flex h-7 min-w-7 items-center justify-center rounded-md border border-border bg-surface-muted px-1.5 font-sans text-xs font-semibold text-foreground">{key}</kbd>)}
                            </dt>
                            <dd className="text-right text-muted-foreground">{text}</dd>
                        </div>
                    ))}
                </dl>
            )}
        </div>
    );
}
