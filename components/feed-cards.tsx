"use client";

import { Play } from "lucide-react";
import Link from "next/link";
import type { ClipCardData } from "@/app/type/sakugabooru";
import { clipLabel } from "@/components/clip-card";
import { ClipImage } from "@/components/clip-image";
import { LinkPending } from "@/components/link-pending";
import { startFeedWith } from "@/lib/feed-start";

/** Des clips en hauteur, comme dans le fil : en toucher un ouvre For you dessus. */
export function FeedCards({ clips }: { clips: ClipCardData[] }) {
    return (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
            {clips.map(clip => (
                <li key={clip.id}>
                    <Link href="/for-you" prefetch={false} onClick={() => startFeedWith(clip)} aria-label={`${clipLabel(clip)}, open in For you`} className="group relative block aspect-[3/4] overflow-hidden rounded-2xl border border-border bg-card transition-colors duration-200 hover:border-white/35">
                        <span className="absolute inset-0 transition-transform duration-500 group-hover:scale-[1.04]"><ClipImage frame={clip.frame} poster={clip.poster} alt="" /></span>
                        <span className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent" />
                        <Play size={20} className="absolute top-3.5 right-3.5 fill-white text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.7)]" aria-hidden="true" />
                        <span className="absolute inset-x-3.5 bottom-3">
                            <span className="line-clamp-2 text-sm font-bold leading-snug text-white">{clip.title}</span>
                            <span className="mt-0.5 block truncate text-xs text-white/70">{clip.animators || 'Unknown animator'}</span>
                        </span>
                        <LinkPending />
                    </Link>
                </li>
            ))}
        </ul>
    );
}
