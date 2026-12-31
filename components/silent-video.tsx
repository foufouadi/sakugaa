"use client";

import { useEffect, useRef, type RefObject } from "react";
import { coverControls } from "@/lib/iphone-controls";

/**
 * Vidéo d'ambiance, sans commandes, même celles de l'iPhone : voir « coverControls ».
 * La place de la vidéo et son lancement reviennent au composant qui l'utilise.
 */
export function SilentVideo({ ref }: { ref: RefObject<HTMLVideoElement | null> }) {
    const canvasRef = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        const [video, canvas] = [ref.current, canvasRef.current];
        return video && canvas ? coverControls(video, canvas) : undefined;
    }, [ref]);

    const place = "absolute inset-0 w-full h-full object-cover pointer-events-none opacity-0";
    return (
        <>
            <video ref={ref} muted playsInline preload="auto" disablePictureInPicture disableRemotePlayback tabIndex={-1} aria-hidden="true" className={place} />
            <canvas ref={canvasRef} aria-hidden="true" className={place} />
        </>
    );
}
