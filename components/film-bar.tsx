"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, type PointerEvent, type ReactNode, type RefObject } from "react";
import { iconButton, type ClipPlayerHandle } from "@/components/clip-player";
import { HoldButton } from "@/components/hold-button";
import type { Frames } from "@/lib/frame-reader";
import type { Gray } from "@/lib/framing";
import { paintGray } from "@/lib/paint-gray";

/** Dessine des images de la vidéo bout à bout, chacune à sa place dans le temps. */
function drawStrip(canvas: HTMLCanvasElement, images: Gray[]) {
    const [{ width, height }, ratio] = [canvas.getBoundingClientRect(), Math.min(2, window.devicePixelRatio || 1)];
    const context = canvas.getContext('2d');
    if (!context || !width || !images.length) return;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    const count = Math.max(1, Math.round(width / (height * images[0]!.width / images[0]!.height)));
    const small = document.createElement('canvas');
    for (let slot = 0; slot < count; slot++) {
        const image = images[Math.min(images.length - 1, Math.floor((slot + 0.5) / count * images.length))]!;
        paintGray(small, image);
        const [from, to] = [Math.round(slot / count * canvas.width), Math.round((slot + 1) / count * canvas.width)];
        context.drawImage(small, from, 0, to - from, canvas.height);
    }
}

interface FilmBarProps {
    player: RefObject<ClipPlayerHandle | null>;
    /** Numéros des images de ce côté ; null tant que la vidéo n'est pas prête. */
    frames: () => Frames | null;
    /** Toutes ses images ; absentes tant qu'elles ne sont pas lues : la barre reste unie. */
    images: Gray[] | undefined;
    /** Ce que la barre bouge. */
    label: string;
    /** Partie montrée, première et dernière image ; toute la vidéo si elle est absente. */
    part?: [number, number] | null | undefined;
    /** L'image affichée est sortie de cette partie. */
    onLeave?: (() => void) | undefined;
    /** À côté du nom de la barre. */
    extra?: ReactNode;
    onMove: (order: number) => void;
    onStep: (direction: 1 | -1, repeated: boolean) => void;
    /** Numéro de l'image ; sur un grand écran, il est au-dessus de la vidéo. */
    count: ReactNode;
}

/** Une bande de petites images à parcourir, et deux flèches pour aller à l'image près. */
export function FilmBar({ player, frames, images, label, part, onLeave, extra, onMove, onStep, count }: FilmBarProps) {
    const input = useRef<HTMLInputElement>(null);
    const strip = useRef<HTMLCanvasElement>(null);
    const head = useRef<HTMLDivElement>(null);
    const framesRef = useRef(frames);
    const leaveRef = useRef(onLeave);
    useEffect(() => { framesRef.current = frames; leaveRef.current = onLeave; });
    const [from, to] = part ?? [0, Infinity];

    useEffect(() => {
        let request = 0;
        const update = () => {
            request = requestAnimationFrame(update);
            const [slider, side, all] = [input.current, player.current, framesRef.current()];
            if (!slider || !side || !all) return;
            const order = all.at(side.time());
            if (order < from || order > to) leaveRef.current?.();
            const last = Math.min(to, all.count - 1);
            slider.min = String(from + 1);
            slider.max = String(last + 1);
            slider.value = String(order + 1);
            head.current?.style.setProperty('left', `${Math.max(0, Math.min(1, (order - from + 0.5) / (last - from + 1))) * 100}%`);
        };
        request = requestAnimationFrame(update);
        return () => cancelAnimationFrame(request);
    }, [player, from, to]);

    useEffect(() => {
        const canvas = strip.current;
        if (!canvas || !images) return;
        const observer = new ResizeObserver(() => drawStrip(canvas, images.slice(from, to + 1)));
        observer.observe(canvas);
        return () => observer.disconnect();
    }, [images, from, to]);

    // On touche la bande n'importe où : sur iPhone, une barre ordinaire ne bouge que si l'on attrape sa poignée.
    const last = useRef(-1);
    const follow = (event: PointerEvent<HTMLDivElement>) => {
        const all = framesRef.current();
        if (!all || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
        const { left, width } = event.currentTarget.getBoundingClientRect();
        const end = Math.min(to, all.count - 1);
        const order = Math.max(from, Math.min(end, from + Math.floor((event.clientX - left) / width * (end - from + 1))));
        if (order === last.current) return;
        last.current = order;
        onMove(order);
    };
    const start = (event: PointerEvent<HTMLDivElement>) => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        input.current?.focus({ preventScroll: true });
        last.current = -1;
        follow(event);
    };

    return (
        <div role="group" aria-label={label}>
            <div className="mb-1.5 h-7 flex items-center justify-center gap-3 text-[13px] text-muted-foreground">
                {label}
                <span aria-hidden="true" className="flex lg:hidden">{count}</span>
                {extra}
            </div>
            <div className="flex items-center gap-1">
                <HoldButton className={iconButton} onStep={repeated => onStep(-1, repeated)} aria-label={`Previous frame, ${label}`} title="Previous frame">
                    <ChevronLeft size={24} aria-hidden="true" />
                </HoldButton>
                <div onPointerDown={start} onPointerMove={follow}
                    className="relative flex-1 min-w-0 h-9 rounded-lg bg-white/10 cursor-pointer touch-none select-none has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-foreground">
                    <canvas ref={strip} aria-hidden="true" className="absolute inset-0 w-full h-full rounded-lg opacity-70" />
                    <div ref={head} aria-hidden="true" className="absolute -inset-y-1 w-1 -ml-0.5 rounded-full bg-foreground shadow-[0_0_0_2px_rgba(0,0,0,0.7)]" />
                    <input ref={input} type="range" min={1} max={1} step={1} defaultValue={1} aria-label={`Frame, ${label}`}
                        onInput={event => onMove(Number(event.currentTarget.value) - 1)} className="absolute inset-0 w-full h-full opacity-0 pointer-events-none" />
                </div>
                <HoldButton className={iconButton} onStep={repeated => onStep(1, repeated)} aria-label={`Next frame, ${label}`} title="Next frame">
                    <ChevronRight size={24} aria-hidden="true" />
                </HoldButton>
            </div>
        </div>
    );
}
