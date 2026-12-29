"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import { X, ZoomIn, ZoomOut } from "lucide-react";
import { FullImage } from "@/components/full-image";

interface ClipImageViewerProps {
    src: string;
    fullSrc: string;
    alt: string;
    width: number;
    height: number;
    /** Prend toute la place que lui donne la page, au lieu de la sienne. */
    fill?: boolean;
}

interface Point { x: number; y: number }
/** À 1, l'image entière. Le décalage part du milieu de l'écran. */
interface View extends Point { scale: number; smooth: boolean }

const WHOLE: View = { scale: 1, x: 0, y: 0, smooth: true };
const MAX_SCALE = 6;
const CLICK_SCALE = 2.5;
const STEP = 1.35;
/** De quoi sortir un coin de l'image de sous les boutons. */
const MARGIN = 80;
/** Zoom, puis déplacement en pixels. */
const KEYS: Record<string, [number, number, number]> = {
    '+': [STEP, 0, 0], '=': [STEP, 0, 0], '-': [1 / STEP, 0, 0],
    ArrowLeft: [1, 80, 0], ArrowRight: [1, -80, 0], ArrowUp: [1, 0, 80], ArrowDown: [1, 0, -80],
};

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const middle = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/** Dessin d'un clip, à agrandir pour le regarder en détail. */
export function ClipImageViewer({ src, fullSrc, alt, width, height, fill = false }: ClipImageViewerProps) {
    const dialogRef = useRef<HTMLDialogElement>(null);
    /** Place de l'image à 100 % : elle grandit dedans, ce cadre garde sa taille. */
    const frameRef = useRef<HTMLDivElement>(null);
    /** null : jamais ouverte, l'image n'est pas encore demandée. */
    const [open, setOpen] = useState<boolean | null>(null);
    const [view, setView] = useState(WHOLE);
    /** Doigts posés, ou souris enfoncée. */
    const fingers = useRef(new Map<number, Point>());
    const press = useRef({ from: { x: 0, y: 0 }, onImage: false, moved: false });

    /** Agrandit « factor » fois ; le point « from » de l'écran arrive en « to ». Sans point : le milieu. */
    const move = useCallback((factor: number, smooth: boolean, from?: Point, to = from) => {
        const dialog = dialogRef.current;
        const frame = frameRef.current;
        if (!dialog || !frame) return;
        const center = { x: dialog.clientWidth / 2, y: dialog.clientHeight / 2 };
        const size = { x: frame.offsetWidth, y: frame.offsetHeight };
        setView(view => {
            const scale = Math.min(MAX_SCALE, Math.max(1, view.scale * factor));
            const place = (axis: 'x' | 'y') => {
                const start = (from ?? center)[axis] - center[axis];
                const end = (to ?? center)[axis] - center[axis];
                // L'image ne peut pas être perdue hors de l'écran.
                const room = scale > 1 ? Math.max(0, size[axis] * scale / 2 - center[axis]) + MARGIN : 0;
                return Math.min(room, Math.max(-room, end - (start - view[axis]) * scale / view.scale));
            };
            return { scale, x: place('x'), y: place('y'), smooth };
        });
    }, []);

    useEffect(() => {
        const dialog = dialogRef.current;
        if (!open || !dialog) return;
        const { overflow } = document.body.style;
        document.body.style.overflow = 'hidden';
        const onKey = (event: KeyboardEvent) => {
            if (event.ctrlKey || event.metaKey || event.altKey) return;
            if (event.key === '0') return setView(WHOLE);
            const [factor, x, y] = KEYS[event.key] ?? [];
            if (factor === undefined) return;
            event.preventDefault();
            move(factor, true, { x: 0, y: 0 }, { x: x!, y: y! });
        };
        // Posé à la main : par React, la page garderait la molette pour elle.
        const onWheel = (event: WheelEvent) => {
            event.preventDefault();
            const pixels = event.deltaY * (event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 33 : 1);
            // Deux doigts sur un pavé tactile : le navigateur annonce « ctrl » et de tout petits pas.
            const amount = pixels * (event.ctrlKey ? 0.01 : 0.002);
            move(Math.exp(-Math.min(0.4, Math.max(-0.4, amount))), false, { x: event.clientX, y: event.clientY });
        };
        window.addEventListener('keydown', onKey);
        dialog.addEventListener('wheel', onWheel, { passive: false });
        return () => {
            document.body.style.overflow = overflow;
            window.removeEventListener('keydown', onKey);
            dialog.removeEventListener('wheel', onWheel);
        };
    }, [open, move]);

    const openViewer = () => {
        setView(WHOLE);
        setOpen(true);
        dialogRef.current?.showModal();
    };

    const down = (event: PointerEvent<HTMLDivElement>) => {
        if (event.button !== 0) return;
        const point = { x: event.clientX, y: event.clientY };
        if (!fingers.current.size) press.current = { from: point, onImage: event.target instanceof HTMLImageElement, moved: false };
        fingers.current.set(event.pointerId, point);
        event.currentTarget.setPointerCapture(event.pointerId);
    };

    const drag = (event: PointerEvent<HTMLDivElement>) => {
        const before = fingers.current.get(event.pointerId);
        if (!before) return;
        const now = { x: event.clientX, y: event.clientY };
        fingers.current.set(event.pointerId, now);
        const other = [...fingers.current].find(([id]) => id !== event.pointerId)?.[1];
        if (other) {
            press.current.moved = true;
            // Le premier écart peut être nul : les deux doigts au même endroit.
            const factor = distance(now, other) / (distance(before, other) || 1);
            move(factor || 1, false, middle(before, other), middle(now, other));
        } else {
            if (distance(now, press.current.from) > 5) press.current.moved = true;
            move(1, false, before, now);
        }
    };

    const up = (event: PointerEvent<HTMLDivElement>) => void fingers.current.delete(event.pointerId);

    const click = () => {
        const { from, onImage, moved } = press.current;
        if (moved) return;
        if (!onImage) dialogRef.current?.close();
        else if (view.scale > 1) setView(WHOLE);
        else move(CLICK_SCALE, true, from);
    };

    const control = "h-9 rounded-full bg-surface-muted/90 border border-white/15 text-xs font-medium text-foreground hover:bg-[#2A2A35] hover:border-white/30 inline-flex items-center justify-center gap-1.5 transition-colors";
    const percent = `${Math.round(view.scale * 100)}%`;

    return (
        <>
            <button
                type="button"
                onClick={openViewer}
                aria-label={`Click to zoom: ${alt}`}
                className={`group relative block w-full cursor-zoom-in -outline-offset-2! ${fill ? 'h-full' : ''}`}
            >
                <FullImage
                    src={src}
                    fullSrc={fullSrc}
                    alt={alt}
                    width={width}
                    height={height}
                    className={`block w-full object-contain mx-auto ${fill ? 'h-full' : 'h-auto max-h-[78vh]'}`}
                />
                <span className="absolute bottom-3 right-3 px-3 py-1.5 rounded-full bg-black/65 backdrop-blur-md border border-white/15 text-xs font-medium text-foreground inline-flex items-center gap-1.5 opacity-80 group-hover:opacity-100 transition-opacity pointer-events-none">
                    <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
                    Click to zoom
                </span>
            </button>

            <dialog
                ref={dialogRef}
                aria-label={alt}
                onClose={() => {
                    setOpen(false);
                    fingers.current.clear();
                }}
                className="fixed inset-0 m-0 w-full h-full max-w-none max-h-none overflow-hidden bg-black/92 backdrop-blur-md text-foreground select-none touch-none opacity-0 open:opacity-100 starting:open:opacity-0 transition-[opacity,overlay,display] transition-discrete duration-200 motion-reduce:transition-none"
            >
                <div className="absolute top-4 right-4 z-10 flex items-center gap-1.5">
                    <button type="button" onClick={() => move(1 / STEP, true)} aria-label="Zoom out" className={`${control} w-9`}>
                        <ZoomOut className="w-4 h-4" aria-hidden="true" />
                    </button>
                    <button type="button" onClick={() => setView(WHOLE)} aria-label={`Reset zoom (${percent})`} className={`${control} px-3 font-mono`}>
                        {percent}
                    </button>
                    <button type="button" onClick={() => move(STEP, true)} aria-label="Zoom in" className={`${control} w-9`}>
                        <ZoomIn className="w-4 h-4" aria-hidden="true" />
                    </button>
                    <button type="button" onClick={() => dialogRef.current?.close()} aria-label="Close zoom view" className={`${control} px-3.5 ml-1`}>
                        <X className="w-4 h-4" aria-hidden="true" />
                        Close
                    </button>
                </div>

                <div
                    onPointerDown={down}
                    onPointerMove={drag}
                    onPointerUp={up}
                    onPointerCancel={up}
                    onClick={click}
                    className={`h-full flex items-center justify-center ${view.scale > 1 ? 'cursor-grab active:cursor-grabbing' : ''}`}
                >
                    {/* Agrandie pour de vrai, et non par « scale » : l'iPhone étirerait l'image déjà réduite à l'écran, toute floue. */}
                    {open !== null && (
                        <div
                            ref={frameRef}
                            style={{
                                width: `min(${width}px, 94vw, ${90 * width / height}vh)`,
                                aspectRatio: `${width} / ${height}`,
                                transform: `translate(${view.x}px, ${view.y}px)`,
                            }}
                            className={`relative shrink-0 ${view.smooth ? 'transition-transform duration-300 ease-out motion-reduce:transition-none' : ''}`}
                        >
                            <FullImage
                                always
                                src={src}
                                fullSrc={fullSrc}
                                alt={alt}
                                draggable={false}
                                style={{
                                    width: `${view.scale * 100}%`,
                                    height: `${view.scale * 100}%`,
                                    left: `${(1 - view.scale) * 50}%`,
                                    top: `${(1 - view.scale) * 50}%`,
                                }}
                                className={`absolute max-w-none ${view.scale > 1 ? '' : 'cursor-zoom-in'} ${view.smooth ? 'transition-[width,height,left,top] duration-300 ease-out motion-reduce:transition-none' : ''}`}
                            />
                        </div>
                    )}
                </div>
            </dialog>
        </>
    );
}
