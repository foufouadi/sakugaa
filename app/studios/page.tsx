import type { Metadata } from 'next';
import Link from 'next/link';
import { ArtistSearch } from '@/components/artist-search';
import { CARD_GRID, cardPriority, CONTAINER } from '@/components/card-grid';
import { MediaCard } from '@/components/media-card';
import { Pagination } from '@/components/pagination';
import { ReadyFrames } from '@/components/ready-frames';
import { studioHref } from '@/lib/featured-artists';
import { getStudios, studioName } from '@/lib/studios';

export const dynamic = 'force-dynamic';

const PER_PAGE = 18;
const MAX_PAGE = 50;

interface PageProps {
    searchParams: Promise<{ page?: string | string[] }>;
}

const parsePage = async (searchParams: PageProps['searchParams']) => Math.min(MAX_PAGE, Math.max(1, parseInt(String((await searchParams).page ?? '1'), 10) || 1));
const noteOf = (anime: number, clips: number) => (anime ? `${anime} anime` : `${clips} ${clips === 1 ? 'clip' : 'clips'}`);
const pageHref = (page: number) => (page > 1 ? `/studios?page=${page}` : '/studios');

export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
    const page = await parsePage(searchParams);
    return {
        title: 'Anime studios' + (page > 1 ? `, page ${page}` : ''),
        description: 'Find a studio and watch its best scenes',
        alternates: { canonical: pageHref(page) },
        ...(page > 1 ? { robots: { index: false, follow: true } } : {}),
    };
}

export default async function StudiosPage({ searchParams }: PageProps) {
    const [page, studios] = await Promise.all([parsePage(searchParams), getStudios().catch(() => [])]);
    const last = Math.max(1, Math.min(MAX_PAGE, Math.ceil(studios.length / PER_PAGE)));
    const shown = studios.slice((page - 1) * PER_PAGE, page * PER_PAGE);

    return (
        <main className="min-h-screen bg-background text-foreground">
            <div className={`${CONTAINER} pt-32 pb-20`}>
                <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-12">
                    <div>
                        <h1 className="text-4xl md:text-6xl font-bold tracking-tight leading-[1.02] text-foreground">Studios</h1>
                        <p className="text-base md:text-lg text-muted-foreground mt-4 max-w-xl">Pick a studio to see its best clips.</p>
                    </div>
                    <ArtistSearch studios={studios.map(({ tag, anime, clips }) => ({ tag, name: studioName(tag), note: noteOf(anime, clips) }))} />
                </div>

                <ReadyFrames clips={shown.map(({ clip }) => clip)} />
                {shown.length === 0 ? (
                    <p className="text-muted-foreground">Nothing here. {page > 1 && <Link href="/studios" className="underline text-foreground">Back to the first page</Link>}</p>
                ) : (
                    <div className={CARD_GRID}>
                        {shown.map(({ tag, anime, clips, clip }, i) => (
                            <MediaCard
                                key={tag}
                                href={studioHref(tag)}
                                clip={clip}
                                alt={`A clip by ${studioName(tag)}`}
                                title={studioName(tag)}
                                subtitle={noteOf(anime, clips)}
                                blurred={clip.explicit}
                                priority={cardPriority(i)}
                            />
                        ))}
                    </div>
                )}

                <Pagination page={page} hasNext={page < last} href={pageHref} last={last} />
            </div>
        </main>
    );
}
