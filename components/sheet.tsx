"use client";

import { X } from "lucide-react";
import { useCallback, useEffect, useRef, type ReactNode } from "react";

/** Tirée plus bas que ça, ou d'un coup sec, la carte se ferme. */
const CLOSE_PX = 120;
const FLICK = 0.6;
/** Remonter la molette d'autant, une fois en haut de la carte, la ferme aussi. */
const CLOSE_WHEEL = 160;
const REST_MS = 160;

interface SheetProps {
    label: string;
    onClose: () => void;
    /** Sa place et sa largeur. */
    className: string;
    /** Assombrit ce qu'il y a derrière. */
    dim?: boolean;
    children: ReactNode;
}

/** Une carte qui monte du bas, par-dessus le fil. Elle se tire vers le bas, ou se ferme en touchant à côté. */
export function Sheet({ label, onClose, className, dim = false, children }: SheetProps) {
    const card = useRef<HTMLDivElement>(null);
    const leaving = useRef(false);
    const close = useCallback(() => {
        const element = card.current;
        if (!element || leaving.current) return;
        leaving.current = true;
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return onClose();
        element.animate([{ transform: element.style.transform || 'none' }, { transform: 'translateY(100%)' }], { duration: 240, easing: 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' }).onfinish = onClose;
    }, [onClose]);

    // La carte se tire vers le bas, comme sur un téléphone ; à la molette, il suffit de remonter.
    useEffect(() => {
        const element = card.current;
        if (!element) return;
        let start: { x: number; y: number; at: number } | null = null;
        let pull = 0;
        const place = (y: number) => {
            pull = y;
            element.style.transform = y ? `translateY(${y}px)` : '';
        };
        const onStart = (event: TouchEvent) => {
            const touch = event.touches[0];
            // Une barre de temps ou une rangée à faire glisser garde son propre geste.
            const busy = (event.target as Element).closest('input, textarea, dialog, [data-row]');
            start = touch && event.touches.length === 1 && !busy && element.scrollTop <= 0 ? { x: touch.clientX, y: touch.clientY, at: event.timeStamp } : null;
        };
        const onMove = (event: TouchEvent) => {
            const touch = event.touches[0];
            if (!start || !touch) return;
            const [dx, dy] = [touch.clientX - start.x, touch.clientY - start.y];
            if (!pull && (dy <= 0 || Math.abs(dx) > dy)) {
                if (Math.hypot(dx, dy) > 8) start = null;
                return;
            }
            event.preventDefault();
            place(Math.max(0, dy));
        };
        const onEnd = (event: TouchEvent) => {
            if (!start || !pull) return;
            const speed = pull / Math.max(1, event.timeStamp - start.at);
            start = null;
            if (pull > CLOSE_PX || speed > FLICK) return close();
            element.animate([{ transform: `translateY(${pull}px)` }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
            place(0);
        };
        let last = 0;
        let climbed = 0;
        let fromTop = false;
        const onWheel = (event: WheelEvent) => {
            // Un geste commencé plus bas ne ferme pas la carte en arrivant en haut.
            if (event.timeStamp - last > REST_MS) [climbed, fromTop] = [0, element.scrollTop <= 0];
            last = event.timeStamp;
            if (!fromTop || event.deltaY >= 0 || event.ctrlKey || (event.target as Element).closest('dialog')) return;
            climbed -= event.deltaMode ? event.deltaY * 40 : event.deltaY;
            if (climbed > CLOSE_WHEEL) close();
        };
        element.addEventListener('touchstart', onStart, { passive: true });
        element.addEventListener('touchmove', onMove, { passive: false });
        element.addEventListener('touchend', onEnd);
        element.addEventListener('touchcancel', onEnd);
        element.addEventListener('wheel', onWheel, { passive: true });
        return () => {
            element.removeEventListener('touchstart', onStart);
            element.removeEventListener('touchmove', onMove);
            element.removeEventListener('touchend', onEnd);
            element.removeEventListener('touchcancel', onEnd);
            element.removeEventListener('wheel', onWheel);
        };
    }, [close]);

    return (
        <div className="absolute inset-0 z-20">
            <button type="button" tabIndex={-1} aria-label="Close" onClick={close} className={`sheet-back absolute inset-0 ${dim ? 'bg-black/60' : ''}`} />
            <div ref={card} role="dialog" aria-label={label} className={`sheet absolute bottom-0 overflow-y-auto overscroll-contain rounded-t-3xl border-t border-white/10 bg-card shadow-2xl ${className}`}>
                <div className="sticky top-0 z-10 flex h-11 items-center justify-center bg-card">
                    <span aria-hidden="true" className="h-1 w-10 rounded-full bg-white/25" />
                    <button type="button" onClick={close} aria-label="Close" className="btn-smooth absolute right-3 flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground hover:bg-white/10 hover:text-foreground"><X size={20} aria-hidden="true" /></button>
                </div>
                {children}
            </div>
        </div>
    );
}
