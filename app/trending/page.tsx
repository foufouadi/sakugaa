import type { Metadata } from 'next';
import Link from 'next/link';
import { CONTAINER } from '@/components/card-grid';
import { ClipGrid } from '@/components/clip-card';
import { PendingLabel } from '@/components/link-pending';
import { Pagination } from '@/components/pagination';
import { ReadyFrames, VISIBLE_CARDS } from '@/components/ready-frames';
import { SortToggle } from '@/components/sort-toggle';
import { COMPARABLE } from '@/lib/comparable';
import { daysAgo, getClipCount, getClips, hasComparable, PAGE_SIZE, SAFE_TAGS } from '@/lib/sakuga';

export const dynamic = 'force-dynamic';

const PERIODS = { week: 7, month: 30 } as const;
type Period = keyof typeof PERIODS;
const MAX_PAGE = 100;

interface PageProps {
    searchParams: Promise<{ period?: string | string[]; page?: string | string[]; compare?: string | string[] }>;
}

async function parse(searchParams: PageProps['searchParams']): Promise<{ period: Period; page: number; comparing: boolean }> {
    const { period, page, compare } = await searchParams;
    return {
        comparing: compare === '1',
        period: period === 'month' ? 'month' : 'week',
        page: Math.min(MAX_PAGE, Math.max(1, parseInt(String(page ?? '1'), 10) || 1)),
    };
}

function trendingHref(period: Period, page = 1, comparing = false) {
    const params = new URLSearchParams();
    if (period === 'month') params.set('period', period);
    if (comparing) params.set('compare', '1');
    if (page > 1) params.set('page', String(page));
    const query = params.toString();
    return query ? `/trending?${query}` : '/trending';
}

export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
    const { period, page, comparing } = await parse(searchParams);
    return {
        title: `Top sakuga clips this ${period}${page > 1 ? `, page ${page}` : ''}`,
        description: `The best-rated anime animation clips of the ${period}, with animator credits.`,
        alternates: { canonical: trendingHref(period, page) },
        ...((page > 1 || comparing) && { robots: { index: false, follow: true } }),
    };
}

const tagsOf = (period: Period) => `date:>=${daysAgo(PERIODS[period])} ${SAFE_TAGS}`;

async function Results({ period, page, comparing }: { period: Period; page: number; comparing: boolean }) {
    const tags = comparing ? `${tagsOf(period)} ${COMPARABLE}` : tagsOf(period);
    const [clips, total] = await Promise.all([getClips(comparing ? tags : `order:score ${tags}`, page, PAGE_SIZE, 1800), getClipCount(tags)]);
    const last = total === null ? undefined : Math.max(1, Math.min(MAX_PAGE, Math.ceil(total / PAGE_SIZE)));
    return (
        <>
            <ReadyFrames clips={clips} />
            {clips.length > 0
                ? <ClipGrid clips={clips} priorityCount={VISIBLE_CARDS} />
                : <p className="py-24 text-center text-muted-foreground">No more clips for this {period}.</p>}
            <Pagination page={page} hasNext={(comparing || clips.length >= PAGE_SIZE) && page < (last ?? MAX_PAGE)} href={next => trendingHref(period, next, comparing)} last={last} />
        </>
    );
}

export default async function TrendingPage({ searchParams }: PageProps) {
    const { period, page, comparing } = await parse(searchParams);
    const canCompare = comparing || await hasComparable(tagsOf(period)).catch(() => true);

    return (
        <main className="min-h-screen bg-background text-foreground">
            <div className={`${CONTAINER} pt-32 pb-20`}>
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 mb-12">
                    <div>
                        <h1 className="text-4xl md:text-6xl font-bold tracking-tight leading-[1.02]">Trending</h1>
                        <p className="text-base md:text-lg text-muted-foreground mt-4">The best-rated clips of the {period}.</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 self-start sm:self-auto">
                        {canCompare && (
                            <Link href={trendingHref(period, 1, !comparing)} prefetch={false} scroll={false} rel="nofollow" aria-pressed={comparing} className={`btn-smooth text-sm px-5 py-2.5 rounded-full font-medium border ${comparing ? 'bg-white text-black border-white' : 'bg-card text-muted-foreground border-border hover:border-white/30 hover:text-foreground'}`}>
                                <PendingLabel>Compare with drawings</PendingLabel>
                            </Link>
                        )}
                        <SortToggle
                            large
                            label="Period"
                            selected={period === 'week' ? 0 : 1}
                            choices={[{ label: 'This week', href: trendingHref('week', 1, comparing) }, { label: 'This month', href: trendingHref('month', 1, comparing) }]}
                        />
                    </div>
                </div>
                <Results period={period} page={page} comparing={comparing} />
            </div>
        </main>
    );
}
