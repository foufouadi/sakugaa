"use client";

import { useEffect, useId, useRef, type CSSProperties } from "react";

const HEART = "M12 21s-7.5-4.7-10-9.3C.3 8.4 1.700 4.500 5.300 3.700 7.900 3.100 10.400 4.300 12 6.700c1.600-2.400 4.100-3.600 6.700-3 3.600.8 5 4.700 3.300 8C19.500 16.300 12 21 12 21z";
const COLORS = ['#fb7185', '#f43f5e', '#fbbf24', '#ffffff', '#f472b6'];
const PIECES = 14;

export interface Tap { id: number; x: number; y: number; tilt: number; /** Là où le cœur s'envole : le bouton du like. */ to: { x: number; y: number } }

/** Un peu de hasard, mais toujours le même pour un même toucher. */
const vary = (seed: number, i: number) => Math.abs(Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453) % 1;

/** Deux touchers : un cœur éclate sous le doigt, se pose, puis file dans le bouton. « onLand » : il y est arrivé. */
export function TapHeart({ tap, onLand }: { tap: Tap; onLand: () => void }) {
    const color = useId();
    const heart = useRef<SVGSVGElement>(null);
    const land = useRef(onLand);
    useEffect(() => { land.current = onLand; });
    const { id, x, y, tilt, to } = tap;

    useEffect(() => {
        const element = heart.current;
        if (!element) return;
        const [dx, dy] = [to.x - x, to.y - y];
        const at = (left: number, top: number, turn: number, wide: number, tall = wide) => `translate(${left}px, ${top}px) rotate(${turn}deg) scale(${wide}, ${tall})`;
        const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const animation = element.animate(calm ? [{ opacity: 1 }, { opacity: 1, offset: 0.6 }, { opacity: 0 }] : [
            { transform: at(0, 0, tilt * 2, 0), opacity: 0, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)' },
            { transform: at(0, 0, tilt, 1.3, 1.18), opacity: 1, offset: 0.16, easing: 'ease-in-out' },
            { transform: at(0, 0, tilt, 0.9, 0.98), offset: 0.28, easing: 'ease-in-out' },
            { transform: at(0, 0, tilt, 1.04), offset: 0.38, easing: 'ease-in-out' },
            { transform: at(0, 0, tilt, 1), offset: 0.52, easing: 'cubic-bezier(0.5, 0, 0.9, 0.6)' },
            // Il prend un peu d'élan vers le haut avant de filer.
            { transform: at(dx * 0.35, dy * 0.2 - 50, tilt / 2, 0.72), offset: 0.76, easing: 'cubic-bezier(0.3, 0.2, 0.7, 1)' },
            { transform: at(dx, dy, 0, 0.18), opacity: 0.9 },
        ], { duration: 950, fill: 'forwards' });
        animation.onfinish = () => land.current();
        return () => animation.cancel();
    }, [x, y, tilt, to]);

    return (
        <span aria-hidden="true" style={{ left: x, top: y }} className="pointer-events-none absolute z-10 h-0 w-0">
            <span className="tap-wave" />
            {Array.from({ length: PIECES }, (_, i) => {
                const angle = (i + vary(id, i) * 0.7) / PIECES * Math.PI * 2;
                const far = 75 + vary(id, i + 50) * 75;
                const size = 6 + vary(id, i + 90) * 12;
                return (
                    <svg key={i} viewBox="0 0 24 24" width={size} height={size} className="tap-piece" style={{ '--x': `${Math.cos(angle) * far}px`, '--y': `${Math.sin(angle) * far}px`, color: COLORS[i % COLORS.length], animationDelay: `${60 + vary(id, i + 20) * 70}ms` } as CSSProperties}>
                        {/* Des petits cœurs et des points. */}
                        {i % 2 ? <circle cx="12" cy="12" r="8" fill="currentColor" /> : <path d={HEART} fill="currentColor" />}
                    </svg>
                );
            })}
            <svg ref={heart} viewBox="0 0 24 24" width={124} height={124} className="absolute -top-[62px] -left-[62px] drop-shadow-[0_8px_28px_rgba(244,63,94,0.55)]">
                <defs>
                    <linearGradient id={color} x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0" stopColor="#ff8fa3" />
                        <stop offset="0.5" stopColor="#ff2d55" />
                        <stop offset="1" stopColor="#d6104a" />
                    </linearGradient>
                </defs>
                <path d={HEART} fill={`url(#${color})`} />
                <path d="M5.2 8.600c.2-1.500 1.200-2.500 2.500-2.700" fill="none" stroke="#fff" strokeOpacity="0.65" strokeWidth="1.300" strokeLinecap="round" />
            </svg>
        </span>
    );
}
