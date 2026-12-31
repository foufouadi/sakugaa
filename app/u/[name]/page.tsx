import type { Metadata } from 'next';
import { CONTAINER } from '@/components/card-grid';
import { PublicProfile } from '@/components/public-page';

interface PageProps { params: Promise<{ name: string }> }

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
    const { name } = await params;
    return { title: name, description: `The anime clips ${name} keeps on Sakugaa`, robots: { index: false, follow: true } };
}

export default async function PersonPage({ params }: PageProps) {
    const { name } = await params;
    return (
        <main className="min-h-screen bg-background text-foreground">
            <div className={`${CONTAINER} pt-32 pb-20`}><PublicProfile key={name} name={name} /></div>
        </main>
    );
}
