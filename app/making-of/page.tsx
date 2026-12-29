import type { Metadata } from 'next';
import { CARD_GRID, cardPriority, CONTAINER } from '@/components/card-grid';
import { ClipCard } from '@/components/clip-card';
import { Pagination } from '@/components/pagination';
import { ReadyFrames } from '@/components/ready-frames';
import { getOthers, getPicks, LAST_PAGE, type Shot } from '@/lib/making-of';
import { STEPS } from '@/lib/stage';

export const dynamic = 'force-dynamic';

interface PageProps {
    searchParams: Promise<{ page?: string | string[] }>;
}

const parse = async (searchParams: PageProps['searchParams']) =>
    Math.min(LAST_PAGE, Math.max(1, parseInt(String((await searchParams).page ?? '1'), 10) || 1));

const pageHref = (page: number) => (page > 1 ? `/making-of?page=${page}` : '/making-of');

export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
    const page = await parse(searchParams);
    return {
        title: `How anime shots are made${page > 1 ? `, page ${page}` : ''}`,
        description: 'Follow anime shots from the storyboard to the screen: layout, key animation, corrections, in-betweens, color and the finished cut.',
        alternates: { canonical: pageHref(page) },
        ...(page > 1 && { robots: { index: false, follow: true } }),
    };
}

/** « first » : la liste commence en haut de la page. */
function ShotGrid({ shots, first }: { shots: Shot[]; first: boolean }) {
    return (
        <ul className={CARD_GRID}>
            {shots.map(({ clip, steps }, i) => (
                <li key={clip.id} className="min-w-0">
                    <ClipCard clip={clip} priority={first ? cardPriority(i) : undefined} />
                    <p className="mt-3 px-1 text-sm text-muted-foreground">{steps.map(step => STEPS[step].label).join(' · ')}</p>
                </li>
            ))}
        </ul>
    );
}

export default async function MakingOfPage({ searchParams }: PageProps) {
    const page = await parse(searchParams);
    const [picks, others] = await Promise.all([page === 1 ? getPicks().catch(() => []) : [], getOthers(page).catch(() => [])]);
    const heading = 'text-2xl md:text-3xl font-bold tracking-tight mb-8';

    return (
        <main className="min-h-screen bg-background text-foreground">
            <div className={`${CONTAINER} pt-32 pb-20`}>
                <h1 className="text-4xl md:text-6xl font-bold tracking-tight leading-[1.02]">Making of</h1>
                <p className="mt-4 mb-12 max-w-2xl text-base md:text-lg leading-relaxed text-muted-foreground">
                    Shots you can follow from the first sketch to the screen. Open one and click through its stages.
                </p>
                <ReadyFrames clips={(picks.length ? picks : others).map(({ clip }) => clip)} />
                {picks.length > 0 && (
                    <section aria-labelledby="picks" className="mb-20">
                        <h2 id="picks" className={heading}>Good ones to start with</h2>
                        <ShotGrid shots={picks} first />
                    </section>
                )}
                <section aria-labelledby="others">
                    <h2 id="others" className={picks.length ? heading : 'sr-only'}>More shots</h2>
                    {others.length > 0
                        ? <ShotGrid shots={others} first={!picks.length} />
                        : <p className="py-24 text-center text-muted-foreground">These shots could not be loaded. Please try again in a minute.</p>}
                    <Pagination page={page} hasNext={page < LAST_PAGE} href={pageHref} last={LAST_PAGE} />
                </section>
            </div>
        </main>
    );
}
