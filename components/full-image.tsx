"use client";

import { useEffect, useState, type ComponentProps } from "react";
import { savesData } from "@/lib/save-data";

interface FullImageProps extends ComponentProps<'img'> {
    /** Version réduite, vite là : elle tient la place en attendant. */
    src: string;
    /** Fichier d'origine : c'est lui qu'on regarde en détail. */
    fullSrc: string;
    alt: string;
    /** Même quand le visiteur économise ses données : il a demandé à voir de près. */
    always?: boolean;
}

/** Dessin dans sa qualité d'origine. */
export function FullImage({ src, fullSrc, alt, always = false, ...props }: FullImageProps) {
    const [ready, setReady] = useState('');

    useEffect(() => {
        if (fullSrc === src || (!always && savesData())) return;
        let wanted = true;
        const image = new Image();
        image.src = fullSrc;
        // Une fois prête à être affichée, pour changer d'un coup. En cas d'échec, la version réduite reste.
        image.decode().then(() => { if (wanted) setReady(fullSrc); }, () => {});
        return () => { wanted = false; };
    }, [src, fullSrc, always]);

    return <img {...props} src={ready === fullSrc ? fullSrc : src} alt={alt} />;
}
