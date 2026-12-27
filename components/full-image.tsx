"use client";

import { useEffect, useState, type ComponentProps } from "react";
import { savesData } from "@/lib/save-data";

interface FullImageProps extends ComponentProps<'img'> {
    /** Version réduite, vite là : elle tient la place en attendant. */
    src: string;
    /** Fichier d'origine : c'est lui qu'on regarde en détail. */
    fullSrc: string;
    alt: string;
}

/** Dessin dans sa qualité d'origine. */
export function FullImage({ src, fullSrc, alt, ...props }: FullImageProps) {
    const [ready, setReady] = useState('');

    useEffect(() => {
        if (fullSrc === src || savesData()) return;
        let wanted = true;
        const image = new Image();
        image.src = fullSrc;
        // Une fois prête à être affichée, pour changer d'un coup. En cas d'échec, la version réduite reste.
        image.decode().then(() => { if (wanted) setReady(fullSrc); }, () => {});
        return () => { wanted = false; };
    }, [src, fullSrc]);

    return <img {...props} src={ready === fullSrc ? fullSrc : src} alt={alt} />;
}
