"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Priority } from "@/components/card-grid";

interface ClipImageProps {
    frame: string;
    /** Miniature basse définition de Sakugabooru : visible en attendant l'image nette, ou seule s'il n'y en a pas. */
    poster: string;
    alt: string;
    /** Absente, l'image nette est chargée quand on s'en approche. */
    priority?: Priority | undefined;
}

const fill = "absolute inset-0 w-full h-full object-cover";
const never = () => () => {};

const waiting = new Map<Element, () => void>();
let observer: IntersectionObserver | undefined;

/**
 * Prévient quand l'image est à moins d'un écran. Le navigateur, lui, demande les images de très loin : sur un téléphone,
 * celles du bas de la page prenaient la connexion à la vidéo du haut.
 */
function whenNear(image: Element, show: () => void) {
    observer ??= new IntersectionObserver(entries => {
        for (const { target, isIntersecting } of entries) if (isIntersecting) waiting.get(target)?.();
    }, { rootMargin: '100% 0px' });
    waiting.set(image, show);
    observer.observe(image);
    return () => {
        waiting.delete(image);
        observer?.unobserve(image);
    };
}

export function ClipImage({ frame, poster, alt, priority }: ClipImageProps) {
    const loading = priority ? 'eager' : 'lazy';
    const urgency = priority === 'first' ? 'high' : 'auto';
    const ref = useRef<HTMLImageElement>(null);
    const [failed, setFailed] = useState(false);
    /** La page vient d'arriver du serveur : une image du haut se montre dès qu'elle est là, sans attendre que React soit prêt. */
    const isFirstView = useSyncExternalStore(never, () => false, () => true);
    const [loaded, setLoaded] = useState(isFirstView && priority !== undefined);
    const [near, setNear] = useState(priority !== undefined);
    const sharp = frame && !failed ? frame : '';

    useEffect(() => {
        if (!near && ref.current) return whenNear(ref.current, () => setNear(true));
    }, [near]);

    useEffect(() => {
        if (!near) return;
        // L'image peut finir avant que React ne prenne la main sur la page.
        const image = ref.current;
        if (!image?.complete) return;
        if (image.naturalWidth === 0) setFailed(true);
        else setLoaded(true);
    }, [sharp, near]);

    if (!sharp) {
        if (!poster) return null;
        // Texte masqué : sinon il s'affiche sur la carte pendant le chargement.
        return <img src={poster} alt={alt} width={1280} height={720} loading={loading} fetchPriority={urgency} decoding="async" className={`${fill} text-transparent`} />;
    }
    return (
        <>
            {poster && (
                // Petite miniature, vite là. Elle reste dessous : l'image nette la recouvre sans laisser voir le fond.
                <img src={poster} alt="" aria-hidden="true" loading={loading} decoding="async" className={fill} />
            )}
            <img
                ref={ref}
                src={near ? sharp : undefined}
                alt={alt}
                width={1280}
                height={720}
                loading={loading}
                fetchPriority={urgency}
                decoding="async"
                onLoad={() => setLoaded(true)}
                onError={() => setFailed(true)}
                className={`${fill} text-transparent transition-opacity duration-300 ${loaded ? 'opacity-100' : 'opacity-0'}`}
            />
        </>
    );
}
