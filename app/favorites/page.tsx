import type { Metadata } from 'next';
import { CONTAINER } from '@/components/card-grid';
import { BooruImport } from '@/components/booru-import';
import { FavoritesList, FavoritesNote, LikesList, MyCollection } from '@/components/favorites-list';
import { SortToggle } from '@/components/sort-toggle';
import { WatchedList } from '@/components/watched';
import { COLLECTION_ID } from '@/lib/collection-rules';

interface PageProps {
    searchParams: Promise<{ view?: string | string[]; collection?: string | string[] }>;
}

const VIEWS = {
    favorites: { title: 'Favorites', description: 'The clips you saved on Sakugaa.' },
    likes: { title: 'Likes', description: 'The clips you liked on Sakugaa.' },
    watched: { title: 'Recently watched', description: 'The clips you watched on Sakugaa.' },
} as const;
type View = keyof typeof VIEWS;

async function readView(searchParams: PageProps['searchParams']): Promise<{ view: View; collection: string | null }> {
    const { view, collection } = await searchParams;
    return {
        view: view === 'watched' || view === 'likes' ? view : 'favorites',
        collection: typeof collection === 'string' && COLLECTION_ID.test(collection) ? collection : null,
    };
}

export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
    const { view, collection } = await readView(searchParams);
    return { ...VIEWS[view], ...(collection && { title: 'Collection' }), robots: { index: false, follow: true } };
}

export default async function FavoritesPage({ searchParams }: PageProps) {
    const { view, collection } = await readView(searchParams);
    if (collection) {
        return (
            <main className="min-h-screen bg-background text-foreground">
                <div className={`${CONTAINER} pt-32 pb-20`}><MyCollection key={collection} id={collection} /></div>
            </main>
        );
    }
    return (
        <main className="min-h-screen bg-background text-foreground">
            <div className={`${CONTAINER} pt-32 pb-20`}>
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 mb-12">
                    <div>
                        <h1 className="text-4xl md:text-6xl font-bold tracking-tight leading-[1.02]">{VIEWS[view].title}</h1>
                        {view === 'watched' ? <p className="text-base md:text-lg text-muted-foreground mt-4">Only kept in this browser, nobody else can see it.</p> : <FavoritesNote />}
                        {view === 'favorites' && <BooruImport />}
                    </div>
                    <div className="self-start sm:self-auto">
                        <SortToggle large label="List" selected={Object.keys(VIEWS).indexOf(view)} choices={[{ label: 'Favorites', href: '/favorites' }, { label: 'Likes', href: '/favorites?view=likes' }, { label: 'Watched', href: '/favorites?view=watched' }]} />
                    </div>
                </div>
                {view === 'watched' ? <WatchedList /> : view === 'likes' ? <LikesList /> : <FavoritesList />}
            </div>
        </main>
    );
}
