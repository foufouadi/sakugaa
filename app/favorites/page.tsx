import type { Metadata } from 'next';
import { CONTAINER } from '@/components/card-grid';
import { BooruImport } from '@/components/booru-import';
import { FavoritesList, FavoritesNote } from '@/components/favorites-list';
import { SortToggle } from '@/components/sort-toggle';
import { WatchedList } from '@/components/watched';

interface PageProps {
    searchParams: Promise<{ view?: string | string[] }>;
}

const isWatched = async (searchParams: PageProps['searchParams']) => (await searchParams).view === 'watched';

export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
    const watched = await isWatched(searchParams);
    return {
        title: watched ? 'Recently watched' : 'Favorites',
        description: watched ? 'The clips you watched on Sakugaa.' : 'The clips you saved on Sakugaa.',
        robots: { index: false, follow: true },
    };
}

export default async function FavoritesPage({ searchParams }: PageProps) {
    const watched = await isWatched(searchParams);
    return (
        <main className="min-h-screen bg-background text-foreground">
            <div className={`${CONTAINER} pt-32 pb-20`}>
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 mb-12">
                    <div>
                        <h1 className="text-4xl md:text-6xl font-bold tracking-tight leading-[1.02]">{watched ? 'Recently watched' : 'Favorites'}</h1>
                        {watched
                            ? <p className="text-base md:text-lg text-muted-foreground mt-4">Only kept in this browser, nobody else can see it.</p>
                            : <><FavoritesNote /><BooruImport /></>}
                    </div>
                    <div className="self-start sm:self-auto">
                        <SortToggle large label="List" selected={watched ? 1 : 0} choices={[{ label: 'Favorites', href: '/favorites' }, { label: 'Watched', href: '/favorites?view=watched' }]} />
                    </div>
                </div>
                {watched ? <WatchedList /> : <FavoritesList />}
            </div>
        </main>
    );
}
