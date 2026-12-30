import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { BackLink } from '@/components/back-link';
import { CONTAINER } from '@/components/card-grid';
import { Trail } from '@/components/json-ld';
import { StudioAnime } from '@/components/studio-anime';
import { isPlainList, parseListState, TagClips } from '@/components/tag-clips';
import { studioHref } from '@/lib/featured-artists';
import { getAddedTags, getClips } from '@/lib/sakuga';
import { resolveStudio, studioAnime, studioName } from '@/lib/studios';

export const dynamic = 'force-dynamic';

interface PageProps {
    params: Promise<{ id: string }>;
    searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export async function generateMetadata({ params, searchParams }: PageProps): Promise<Metadata> {
    const tag = resolveStudio((await params).id);
    if (!tag) return { title: 'Studio not found', robots: { index: false } };
    const state = parseListState(await searchParams);
    return {
        title: `${studioName(tag)} sakuga clips` + (state.page > 1 ? `, page ${state.page}` : ''),
        description: `The best scenes animated by ${studioName(tag)}`,
        alternates: { canonical: studioHref(tag) },
        ...(isPlainList(state) ? {} : { robots: { index: false, follow: true } }),
    };
}

export default async function StudioPage({ params, searchParams }: PageProps) {
    const tag = resolveStudio((await params).id);
    if (!tag) notFound();

    const name = studioName(tag);
    const [visible, state] = await Promise.all([getClips(tag, 1, 1, 21_600).catch(() => null), searchParams.then(p => parseListState(p))]);
    if (visible?.length === 0) notFound();

    return (
        <main className="min-h-screen bg-background text-foreground">
            <Trail steps={[['Studios', '/studios'], [name]]} />
            <div className={`${CONTAINER} pt-32 pb-20`}>
                <BackLink href="/studios">All studios</BackLink>
                <div className="mt-8">
                    <TagClips tag={tag} title={name} basePath={studioHref(tag)} state={state} withAnime top={<StudioAnime anime={studioAnime(getAddedTags(), tag)} />} />
                </div>
            </div>
        </main>
    );
}
