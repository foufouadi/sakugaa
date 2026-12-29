import type { Metadata } from 'next';
import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { CARD_GRID, cardPriority, CONTAINER } from '@/components/card-grid';
import { PendingLabel } from '@/components/link-pending';
import { ReadyFrames } from '@/components/ready-frames';
import { ShotCard } from '@/components/shot-card';
import { getPicks } from '@/lib/making-of';
import { ALL_STAGED } from '@/lib/staged';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
    title: 'How anime shots are made',
    description: 'Follow anime shots from the storyboard to the screen: layout, key animation, corrections, in-betweens, color and the finished cut.',
    alternates: { canonical: '/making-of' },
};

export default async function MakingOfPage() {
    const picks = await getPicks().catch(() => []);

    return (
        <main className="min-h-screen bg-background text-foreground">
            <div className={`${CONTAINER} pt-32 pb-20`}>
                <h1 className="text-4xl md:text-6xl font-bold tracking-tight leading-[1.02]">Making of</h1>
                <p className="mt-4 mb-12 max-w-2xl text-base md:text-lg leading-relaxed text-muted-foreground">
                    Some of the best cuts with their original drawings. Storyboards, layouts, key animation, whatever we could find
                </p>
                <ReadyFrames clips={picks.map(({ clip }) => clip)} />
                {picks.length > 0 ? (
                    <section aria-labelledby="picks">
                        <h2 id="picks" className="text-2xl md:text-3xl font-bold tracking-tight mb-8">Start with these</h2>
                        <ul className={CARD_GRID}>
                            {picks.map(({ clip, steps }, i) => (
                                <li key={clip.id} className="min-w-0"><ShotCard clip={clip} steps={steps} priority={cardPriority(i)} /></li>
                            ))}
                        </ul>
                    </section>
                ) : <p className="py-24 text-center text-muted-foreground">These shots could not be loaded. Please try again in a minute.</p>}
                <div className="mt-14 flex justify-center">
                    <Link href={ALL_STAGED} prefetch={false} className="group btn-smooth inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-foreground text-background text-sm font-semibold hover:bg-white">
                        <PendingLabel>See all 650 <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" /></PendingLabel>
                    </Link>
                </div>
            </div>
        </main>
    );
}
