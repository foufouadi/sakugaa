import Link from 'next/link';
import { PendingLabel } from '@/components/link-pending';

/** Anime d'un studio, comme les saisons d'un anime (season-bar.tsx) : sur mobile, une seule ligne qui défile. */
export const StudioAnime = ({ anime }: { anime: { name: string; href: string }[] }) => anime.length > 0 && (
    <nav aria-label="Anime" className="sm:flex items-start gap-4">
        <p className="w-16 shrink-0 mb-2 sm:mb-0 sm:pt-1 text-sm text-muted-foreground">Anime</p>
        <div className="flex gap-2 overflow-x-auto sm:flex-wrap -mx-5 px-5 sm:mx-0 sm:px-0 [scrollbar-width:none]">
            {anime.map(({ name, href }) => (
                <Link key={href} href={href} prefetch={false} className="btn-smooth shrink-0 whitespace-nowrap text-xs px-3.5 py-1.5 rounded-full font-medium border bg-card text-muted-foreground border-border hover:border-white/30 hover:text-foreground">
                    <PendingLabel>{name}</PendingLabel>
                </Link>
            ))}
        </div>
    </nav>
);
