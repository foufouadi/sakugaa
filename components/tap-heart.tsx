"use client";

import { useEffect, useRef } from "react";

export interface Tap { id: number; x: number; y: number; tilt: number }

/** Deux touchers : un cœur se pose sous le doigt, puis s'en va. « onDone » : il a disparu. */
export function TapHeart({ tap: { x, y, tilt }, onDone }: { tap: Tap; onDone: () => void }) {
    const heart = useRef<SVGSVGElement>(null);
    const done = useRef(onDone);
    useEffect(() => { done.current = onDone; });

    useEffect(() => {
        const element = heart.current;
        if (!element) return;
        const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const at = (scale: number, rise = 0) => `translateY(${rise}px) rotate(${tilt}deg) scale(${scale})`;
        const animation = element.animate(calm ? [{ opacity: 1 }, { opacity: 1, offset: 0.6 }, { opacity: 0 }] : [
            { transform: at(0.2), opacity: 0, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)' },
            { transform: at(1.16), opacity: 1, offset: 0.2, easing: 'ease-in-out' },
            { transform: at(0.95), offset: 0.33, easing: 'ease-in-out' },
            { transform: at(1), offset: 0.45 },
            { transform: at(1), opacity: 1, offset: 0.68, easing: 'cubic-bezier(0.4, 0, 1, 1)' },
            { transform: at(1.25, -46), opacity: 0 },
        ], { duration: 850, fill: 'forwards' });
        animation.onfinish = () => done.current();
        return () => animation.cancel();
    }, [tilt]);

    return (
        <svg ref={heart} aria-hidden="true" viewBox="0 0 24 24" style={{ left: x - 48, top: y - 48 }} className="pointer-events-none absolute z-10 h-24 w-24 fill-[#ff2d55]">
            <path d="M12 21.350l-1.450-1.320C5.400 15.360 2 12.280 2 8.500 2 5.420 4.420 3 7.500 3c1.740 0 3.410.810 4.500 2.090C13.090 3.810 14.760 3 16.500 3 19.580 3 22 5.420 22 8.500c0 3.780-3.400 6.860-8.550 11.540L12 21.350z" />
        </svg>
    );
}
