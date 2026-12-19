import { ImagesReady } from "@/components/images-ready";
import { PrepareFrames } from "@/components/prepare-frames";
import type { ClipCardData } from "@/app/type/sakugabooru";

/** Nombre de cartes visibles à l'ouverture sur un grand écran. */
export const VISIBLE_CARDS = 9;

/** À placer avant une liste de cartes : prépare leurs images, et attend les miniatures quand on change de page. */
export function ReadyFrames({ clips }: { clips: (Pick<ClipCardData, 'frame' | 'poster'> | null)[] }) {
    // Le navigateur demande lui-même les premières, et montre la miniature de Sakugabooru en attendant.
    const later = [...new Set(clips.map(clip => clip?.frame ?? '').filter(Boolean))].slice(VISIBLE_CARDS);
    const sources = clips.slice(0, VISIBLE_CARDS).map(clip => clip?.poster || '').filter(Boolean);
    return (
        <>
            <PrepareFrames frames={later} />
            <ImagesReady key={sources.join()} sources={sources} />
        </>
    );
}
