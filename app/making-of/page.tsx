import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { CARD_GRID, cardPriority, CONTAINER } from '@/components/card-grid';
import { clipLabel } from '@/components/clip-card';
import { ClipStage } from '@/components/clip-stage';
import { ClipVersions } from '@/components/clip-versions';
import { Pagination } from '@/components/pagination';
import { ReadyFrames } from '@/components/ready-frames';
import { ShotCard } from '@/components/shot-card';
import { FEATURED, getOthers, getPicks, LAST_PAGE, type Shot } from '@/lib/making-of';
import { getClip } from '@/lib/sakuga';
import { groupSteps } from '@/lib/stage';
import type { ClipDetail } from '@/app/type/sakugabooru';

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
                <li key={clip.id} className="min-w-0"><ShotCard clip={clip} steps={steps} priority={first ? cardPriority(i) : undefined} /></li>
            ))}
        </ul>
    );
}

/** Un plan en grand, à parcourir sans quitter la page. */
function Featured({ clip, children }: { clip: ClipDetail | null; children: ReactNode }) {
    const groups = groupSteps(clip?.versions ?? []);
    const current = clip?.rating === 's' && groups.length > 0 && clip.versions.find(version => version.id === clip.id);
    if (!clip || !current) return <div className="mb-12">{children}</div>;
    return (
        <div className="mb-20 grid grid-cols-1 gap-8 lg:grid-cols-3 lg:gap-10">
            <div className="lg:pt-6">
                {children}
                <p className="mt-6 text-foreground font-semibold">{clip.title}</p>
                <p className="mt-0.5 text-sm text-muted-foreground">{clip.animators}</p>
                <Link href={`/clips/${clip.id}`} prefetch={false} className="mt-3 inline-block text-sm text-foreground underline decoration-white/30 underline-offset-4 hover:decoration-white">Open this clip</Link>
            </div>
            <div className="min-w-0 lg:col-span-2">
                <ClipStage guest groups={groups} current={current} title={clipLabel(clip)} start={{}} credits={undefined} />
                <ClipVersions hidden versions={clip.versions} currentId={clip.id} />
            </div>
        </div>
    );
}

export default async function MakingOfPage({ searchParams }: PageProps) {
    const page = await parse(searchParams);
    const [featured, picks, others] = await Promise.all([
        page === 1 ? getClip(FEATURED).catch(() => null) : null,
        page === 1 ? getPicks().catch(() => []) : [],
        getOthers(page).catch(() => []),
    ]);
    const heading = 'text-2xl md:text-3xl font-bold tracking-tight mb-8';

    return (
        <main className="min-h-screen bg-background text-foreground">
            <div className={`${CONTAINER} pt-28 pb-20`}>
                <Featured clip={featured}>
                    <h1 className="text-4xl md:text-6xl font-bold tracking-tight leading-[1.02]">Making of</h1>
                    <p className="mt-4 max-w-2xl text-base md:text-lg leading-relaxed text-muted-foreground">
                        Shots you can follow from the first sketch to the screen. Pick a stage, or play them all.
                    </p>
                </Featured>
                <ReadyFrames clips={(picks.length ? picks : others).map(({ clip }) => clip)} />
                {picks.length > 0 && (
                    <section aria-labelledby="picks" className="mb-20">
                        <h2 id="picks" className={heading}>Good ones to start with</h2>
                        <ShotGrid shots={picks} first={!featured} />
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
