import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CONTAINER } from '@/components/card-grid';
import { ClipGrid } from '@/components/clip-card';
import { Pagination } from '@/components/pagination';
import { PAGE_SIZE } from '@/lib/sakuga';
import { getPosting, getPosts } from '@/lib/visitor-clips';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
    title: 'Clips from visitors',
    description: 'Sakuga cuts shared by the people who use Sakugaa. Each one is checked by hand before it goes online.',
    alternates: { canonical: '/posts' },
};

interface PageProps {
    searchParams: Promise<{ page?: string | string[] }>;
}

export default async function PostsPage({ searchParams }: PageProps) {
    const { open, count } = getPosting();
    if (!open && !count) notFound();
    const last = Math.max(1, Math.ceil(count / PAGE_SIZE));
    const page = Math.min(last, Math.max(1, parseInt(String((await searchParams).page ?? '1'), 10) || 1));
    const clips = await getPosts(page);

    return (
        <main className="min-h-screen bg-background text-foreground">
            <div className={`${CONTAINER} pt-32 pb-20 min-h-[80vh]`}>
                <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
                    <div>
                        <h1 className="text-4xl md:text-6xl font-bold tracking-tight leading-[1.02]">Clips from visitors</h1>
                        <p className="mt-4 text-muted-foreground">Cuts shared by the people who use the site. Each one is checked by hand before it goes online.</p>
                    </div>
                    {open && (
                        <Link href="/posts/new" prefetch={false} className="btn-smooth inline-flex h-12 items-center rounded-full border border-white/15 bg-[#23232C] px-8 font-semibold text-foreground hover:border-white/30 hover:bg-[#2E2E3A]">
                            Post a clip
                        </Link>
                    )}
                </div>
                {clips.length ? <ClipGrid clips={clips} first /> : <p className="py-24 text-center text-muted-foreground">Nothing here yet. The first one could be yours.</p>}
                <Pagination page={page} hasNext={page < last} href={next => (next > 1 ? `/posts?page=${next}` : '/posts')} last={last} />
            </div>
        </main>
    );
}
