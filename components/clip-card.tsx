import { UserRound } from "lucide-react";
import { CARD_GRID, cardPriority, type Priority } from "@/components/card-grid";
import { ClipListArea } from "@/components/clip-list";
import { CardFavorite } from "@/components/favorite-button";
import { MediaCard } from "@/components/media-card";
import type { ClipCardData } from "@/app/type/sakugabooru";

export function clipLabel({ title, animators }: ClipCardData): string {
    return animators && animators !== title ? `${title} by ${animators}` : title;
}

export function ClipCard({ clip, priority, className }: { clip: ClipCardData; priority?: Priority | undefined; className?: string }) {
    return (
        <MediaCard
            href={`/clips/${clip.id}`}
            clip={clip}
            alt={clipLabel(clip)}
            title={clip.title}
            subtitle={clip.animators || 'Unknown animator'}
            score={clip.score}
            comparable={clip.comparable ?? false}
            priority={priority}
            blurred={clip.explicit}
            action={<CardFavorite clip={clip} />}
            {...(className && { className })}
        >
            {clip.explicit && (
                <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/35 pointer-events-none group-hover:opacity-0 group-focus-visible:opacity-0 transition-opacity duration-200">
                    <div className="relative flex h-12 w-12 items-center justify-center rounded-full border border-white/35 bg-black/60">
                        <UserRound className="h-6 w-6 text-foreground" strokeWidth={1.8} aria-hidden="true" />
                        <span className="absolute -bottom-1 -right-1 rounded-full bg-[#262630] border border-white/25 px-1.5 py-0.5 text-[10px] font-extrabold leading-none text-foreground">
                            18+
                        </span>
                    </div>
                </div>
            )}
        </MediaCard>
    );
}

/** Sous chaque carte, ce qu'elle contient : « Layout → Key animation → Finished shot ». */
function StageLine({ stages }: { stages: string[] }) {
    return (
        <p className="mt-2.5 flex flex-wrap gap-x-1.5 px-1 text-[13px] text-muted-foreground">
            {stages.map((stage, i) => (
                <span key={stage} className="whitespace-nowrap">
                    {i > 0 && <span aria-hidden="true" className="mr-1.5 opacity-50">→</span>}
                    {stage}
                </span>
            ))}
        </p>
    );
}

/** Sur un petit écran, une rangée à faire défiler du doigt : la suite de la page reste proche. */
const STRIP = '-mx-5 flex snap-x scroll-px-5 gap-4 overflow-x-auto px-5 [scrollbar-width:none] md:-mx-10 md:scroll-px-10 md:px-10 lg:mx-0 lg:grid lg:grid-cols-3 lg:gap-8 lg:overflow-visible lg:px-0 2xl:gap-12';

/** « first » : la liste commence en haut de la page. « strip » : une seule rangée sur un petit écran. */
export function ClipGrid({ clips, first = false, strip = false }: { clips: ClipCardData[]; first?: boolean; strip?: boolean }) {
    return (
        <>
            {/* Pour les lecteurs d'écran, qui vont de titre en titre. */}
            {first && <h2 className="sr-only">Clips</h2>}
            <ClipListArea paged={first} className={strip ? STRIP : CARD_GRID}>
                {clips.map((clip, i) => (
                    <div key={clip.id} className={strip ? 'w-[80%] shrink-0 snap-start sm:w-[46%] lg:w-auto lg:min-w-0' : 'min-w-0'}>
                        <ClipCard clip={clip} priority={first ? cardPriority(i) : undefined} />
                        {clip.stages && clip.stages.length > 0 && <StageLine stages={clip.stages} />}
                    </div>
                ))}
            </ClipListArea>
        </>
    );
}
