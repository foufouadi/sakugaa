"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import type { Priority } from "@/components/card-grid";
import { ClipImage } from "@/components/clip-image";
import { SilentVideo } from "@/components/silent-video";
import { loadLight } from "@/lib/light-video";
import { savesData } from "@/lib/save-data";

const HOVER_DELAY = 120;
const SETTLE_DELAY = 250;

/**
 * Écrans tactiles : pas de survol, on lit donc automatiquement la carte la plus
 * proche du centre de l'écran, une seule à la fois, pour préserver la connexion.
 */
type SetActive = (active: boolean) => void;
const cards = new Map<Element, SetActive>();
const visible = new Set<Element>();
let observer: IntersectionObserver | null = null;
let current: Element | null = null;
let settleTimer: ReturnType<typeof setTimeout> | undefined;

function activateClosest() {
    const middle = window.innerHeight / 2;
    let best: Element | null = null;
    let bestDistance = Infinity;
    for (const element of visible) {
        const rect = element.getBoundingClientRect();
        const distance = Math.abs(rect.top + rect.height / 2 - middle);
        if (distance < bestDistance) {
            best = element;
            bestDistance = distance;
        }
    }
    if (best === current) return;
    if (current) cards.get(current)?.(false);
    current = best;
    if (best) cards.get(best)?.(true);
}

function scheduleActivation() {
    clearTimeout(settleTimer);
    settleTimer = setTimeout(activateClosest, SETTLE_DELAY);
}

function hide(element: Element) {
    visible.delete(element);
    if (element === current) current = null;
}

function observeTouch(element: Element, setActive: SetActive) {
    observer ??= new IntersectionObserver((entries) => {
        for (const { target, isIntersecting } of entries) {
            if (isIntersecting) {
                visible.add(target);
            } else {
                hide(target);
                cards.get(target)?.(false);
            }
        }
        scheduleActivation();
    }, { threshold: 0.6 });

    if (cards.size === 0) window.addEventListener('scroll', scheduleActivation, { passive: true });
    cards.set(element, setActive);
    observer.observe(element);

    return () => {
        observer?.unobserve(element);
        cards.delete(element);
        hide(element);
        if (cards.size === 0) window.removeEventListener('scroll', scheduleActivation);
    };
}

export const shouldSaveData = () => savesData() || window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function PreviewVideo({ src }: { src: string }) {
    const ref = useRef<HTMLVideoElement>(null);
    const [blocked, setBlocked] = useState(false);

    useEffect(() => {
        const video = ref.current;
        if (!video) return;
        // Économie d'énergie sur iPhone : lecture refusée, on garde la miniature.
        const play = () => void video.play().catch((error: DOMException) => {
            if (error.name === 'NotAllowedError') setBlocked(true);
        });
        // À la souris, on reste sur la carte pour regarder : le clip continue après l'extrait.
        const whole = window.matchMedia('(hover: hover)').matches && !savesData();
        const stop = loadLight(video, { src, width: 854, whole, play });
        play();
        return stop;
    }, [src]);

    if (blocked) return null;

    return <SilentVideo ref={ref} />;
}

/** Vrai pendant le survol de la carte parente ou, sur un écran tactile, quand elle est la plus proche du milieu. */
export function useActiveCard(ref: RefObject<HTMLElement | null>, enabled: boolean): boolean {
    const [active, setActive] = useState(false);

    useEffect(() => {
        const element = ref.current;
        if (!element || !enabled) return;

        if (window.matchMedia('(hover: none)').matches) {
            return shouldSaveData() ? undefined : observeTouch(element, setActive);
        }

        const card = element.closest<HTMLElement>('[data-clip-card]') ?? element;
        let timer: ReturnType<typeof setTimeout> | undefined;
        const start = () => {
            clearTimeout(timer);
            timer = setTimeout(() => setActive(true), HOVER_DELAY);
        };
        const stop = () => {
            clearTimeout(timer);
            setActive(false);
        };
        card.addEventListener('pointerenter', start);
        card.addEventListener('pointerleave', stop);
        card.addEventListener('focusin', start);
        card.addEventListener('focusout', stop);
        return () => {
            clearTimeout(timer);
            card.removeEventListener('pointerenter', start);
            card.removeEventListener('pointerleave', stop);
            card.removeEventListener('focusin', start);
            card.removeEventListener('focusout', stop);
        };
    }, [ref, enabled]);

    return active;
}

interface ClipPreviewProps {
    /** Vide pour une image fixe. */
    videoSrc: string;
    /** Première image nette de la vidéo. */
    frame: string;
    poster: string;
    alt: string;
    priority?: Priority | undefined;
}

/**
 * Première image du clip, puis la vidéo au survol de la carte parente, en commençant par un extrait léger.
 * La vidéo n'existe dans la page que pendant le survol : rien n'est téléchargé avant.
 */
export function ClipPreview({ videoSrc, frame, poster, alt, priority }: ClipPreviewProps) {
    const ref = useRef<HTMLDivElement>(null);
    const active = useActiveCard(ref, Boolean(videoSrc));

    return (
        <div ref={ref} className="absolute inset-0 bg-surface-muted">
            <ClipImage frame={frame} poster={poster} alt={alt} priority={priority} />
            {active && <PreviewVideo src={videoSrc} />}
        </div>
    );
}
