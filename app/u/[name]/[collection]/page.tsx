import type { Metadata } from 'next';
import { CONTAINER } from '@/components/card-grid';
import { PublicCollection } from '@/components/public-page';

interface PageProps { params: Promise<{ name: string; collection: string }> }

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
    const { name } = await params;
    return { title: `A collection by ${name}`, description: `The anime clips ${name} keeps on Sakugaa`, robots: { index: false, follow: true } };
}

export default async function SharedCollectionPage({ params }: PageProps) {
    const { name, collection } = await params;
    return (
        <main className="min-h-screen bg-background text-foreground">
            <div className={`${CONTAINER} pt-32 pb-20`}><PublicCollection key={collection} name={name} id={collection} /></div>
        </main>
    );
}
