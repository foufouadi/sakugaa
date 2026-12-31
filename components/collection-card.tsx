import { Bookmark, Lock } from "lucide-react";
import Link from "next/link";
import type { ClipCardData } from "@/app/type/sakugabooru";
import { ClipImage } from "@/components/clip-image";
import { LinkPending } from "@/components/link-pending";

export const COLLECTION_GRID = 'grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4 2xl:grid-cols-5';

/** Une collection, avec son dernier clip en couverture. Le cadenas : elle est privée. */
export function CollectionCard({ href, name, count, cover, locked }: { href: string; name: string; count: number; cover: ClipCardData | null | undefined; locked: boolean }) {
    return (
        <Link href={href} prefetch={false} className="group relative block aspect-[4/3] overflow-hidden rounded-2xl border border-border bg-card transition-colors duration-200 hover:border-white/35">
            {cover
                ? <span className={`absolute inset-0 transition-transform duration-500 group-hover:scale-[1.04] ${cover.explicit ? 'blur-xl' : ''}`}><ClipImage frame={cover.frame} poster={cover.poster} alt="" /></span>
                : <span className="absolute inset-0 flex items-center justify-center text-white/20"><Bookmark size={36} aria-hidden="true" /></span>}
            <span className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-transparent" />
            <span className="absolute inset-x-4 bottom-3.5 flex items-end justify-between gap-3">
                <span className="min-w-0">
                    <span className="block truncate font-bold text-white">{name}</span>
                    <span className="block text-sm text-white/70">{count} {count === 1 ? 'clip' : 'clips'}</span>
                </span>
                {locked && <Lock size={18} className="mb-0.5 shrink-0 text-white/85" aria-label="Private" />}
            </span>
            <LinkPending />
        </Link>
    );
}
