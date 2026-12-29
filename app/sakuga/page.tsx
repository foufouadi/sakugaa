import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { CARD_GRID, CONTAINER } from '@/components/card-grid';
import { clipLabel } from '@/components/clip-card';
import { ClipImage } from '@/components/clip-image';
import { CompareDemo } from '@/components/compare-demo';
import { HeroVideo } from '@/components/hero-video';
import { COMPARISON, hasComparison } from '@/components/home-showcase';
import { LinkPending, PendingLabel } from '@/components/link-pending';
import { MediaCard } from '@/components/media-card';
import { ReadyFrames } from '@/components/ready-frames';
import { ALL_STAGED } from '@/lib/staged';
import { getClips, SAFE_TAGS } from '@/lib/sakuga';

export const dynamic = 'force-dynamic';

const title = 'What is sakuga? Anime animation explained';
const description = 'Sakuga are the cuts where you stop following the story to watch the animation. Smears, impact frames, debris: what to look for, with clips.';

export const metadata: Metadata = {
    title,
    description,
    alternates: { canonical: '/sakuga' },
    openGraph: { title, description, url: '/sakuga', siteName: 'Sakugaa', type: 'article', locale: 'en_US' },
};

/** Ce qu'on remarque dans un beau plan, avec l'étiquette de Sakugabooru qui le montre. Une ligne courte : la carte la coupe. */
const SIGNS = [
    { tag: 'smears', name: 'Smears', text: 'Stretched drawings for speed' },
    { tag: 'impact_frames', name: 'Impact frames', text: 'Stark drawings on a hit', skip: 2 },
    { tag: 'debris', name: 'Debris', text: 'Rubble that sells a blow', skip: 3 },
    { tag: 'effects', name: 'Effects', text: 'Fire, smoke and water' },
    { tag: 'background_animation', name: 'Background animation', text: 'The scenery moves too' },
    { tag: 'character_acting', name: 'Character acting', text: 'Gestures with personality' },
];

const ANIMATORS = [
    { tag: 'yutaka_nakamura', href: '/artists/yutaka-nakamura', name: 'Yutaka Nakamura', text: 'Fights where the ground breaks into cubes' },
    { tag: 'ichiro_itano', href: '/artists/ichiro-itano', name: 'Ichiro Itano', text: 'Missile swarms, the “Itano circus”' },
    { tag: 'arifumi_imai', href: '/artists/arifumi-imai', name: 'Arifumi Imai', text: 'The flying chases of Attack on Titan' },
];

const heading = 'text-2xl md:text-3xl font-bold tracking-tight text-foreground mb-8';

const best = (tags: string, limit: number) => getClips(`order:score ${tags} ${SAFE_TAGS}`, 1, limit, 86_400).catch(() => []);

export default async function SakugaPage() {
    const [top, signs, animators] = await Promise.all([
        best('animated', 1),
        Promise.all(SIGNS.map(({ tag }) => best(`animated ${tag}`, 8))),
        Promise.all(ANIMATORS.map(({ tag }) => best(`animated ${tag}`, 8))),
    ]);
    const hero = top[0];
    // Les mêmes plans célèbres reviennent d'une étiquette à l'autre : chaque carte en montre un différent.
    const used = new Set(hero ? [hero.id] : []);
    const pick = (clips: typeof top, skip = 0) => {
        const free = clips.filter(c => !used.has(c.id));
        const clip = free[skip] ?? free[0] ?? clips[0] ?? null;
        if (clip) used.add(clip.id);
        return clip;
    };
    const signCards = SIGNS.map((sign, i) => ({ ...sign, clip: pick(signs[i]!, 'skip' in sign ? sign.skip : 0) }));
    const animatorCards = ANIMATORS.map((animator, i) => ({ ...animator, clip: pick(animators[i]!) }));

    return (
        <main className="min-h-screen bg-background text-foreground">
            <ReadyFrames clips={[...signCards, ...animatorCards].map(card => card.clip)} />

            <section className="pt-32 pb-10">
                <div className={`${CONTAINER} text-center`}>
                    <h1 className="text-4xl sm:text-6xl font-bold tracking-[-0.03em] leading-[1.05]">What is sakuga?</h1>
                    <p className="mt-5 max-w-2xl mx-auto text-base sm:text-lg text-muted-foreground leading-relaxed">
                        In Japanese, <span className="text-foreground">作画</span> just means drawing the animation. Fans use it
                        for the cuts where you forget the story and watch the movement.
                    </p>
                </div>
            </section>

            {hero && (
                <section className="pb-20 lg:pb-28">
                    <div className={CONTAINER}>
                        <Link href={`/clips/${hero.id}`} prefetch={false} className="group relative block mx-auto max-w-6xl aspect-video overflow-hidden rounded-3xl border border-border bg-card transition-colors hover:border-white/30">
                            <ClipImage frame={hero.frame} poster={hero.poster} alt={clipLabel(hero)} priority="first" />
                            {hero.isVideo && <HeroVideo src={hero.videoSrc} />}
                            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                            <div className="absolute inset-x-0 bottom-0 p-4 md:p-7 flex items-end justify-between gap-4">
                                <div className="min-w-0 text-left">
                                    <h2 className="text-lg md:text-2xl font-bold text-white truncate">{hero.title}</h2>
                                    <p className="text-sm text-white/80 truncate">{hero.animators || 'Unknown animator'}</p>
                                </div>
                                <ArrowRight className="w-5 h-5 shrink-0 text-white transition-transform group-hover:translate-x-1" aria-hidden="true" />
                            </div>
                            <LinkPending />
                        </Link>
                    </div>
                </section>
            )}

            <section className="pb-20 lg:pb-28">
                <div className={CONTAINER}>
                    <h2 className={heading}>What to look for</h2>
                    <div className={CARD_GRID}>
                        {signCards.map(({ tag, name, text, clip }) => (
                            <MediaCard key={tag} href={`/animations?search=${tag}`} clip={clip} alt={`${name} in anime`} title={name} subtitle={text} />
                        ))}
                    </div>
                </div>
            </section>

            {hasComparison() && (
                <section className="pb-20 lg:pb-28">
                    <div className={CONTAINER}>
                        <h2 className="text-2xl md:text-3xl font-bold tracking-tight">It starts on paper</h2>
                        <p className="mt-3 mb-8 max-w-xl text-muted-foreground leading-relaxed">
                            The animator draws the key poses first. Here is one cut, as drawings and finished, frame for frame.
                        </p>
                        <CompareDemo href={COMPARISON.href} title={COMPARISON.title} left={COMPARISON.left} right={COMPARISON.right} />
                        <p className="mt-4 text-sm text-muted-foreground">{COMPARISON.title}, {COMPARISON.animators}</p>
                        <p className="mt-6 text-muted-foreground">
                            Some shots have even more to show: <Link href={ALL_STAGED} prefetch={false} className="text-foreground underline decoration-white/30 underline-offset-4 hover:decoration-white">follow them from storyboard to screen</Link>.
                        </p>
                    </div>
                </section>
            )}

            <section className="pb-20 lg:pb-24">
                <div className={CONTAINER}>
                    <h2 className={heading}>Three animators to start with</h2>
                    <div className={CARD_GRID}>
                        {animatorCards.map(({ tag, href, name, text, clip }) => (
                            <MediaCard key={tag} href={href} clip={clip} alt={`${name} sakuga clips`} title={name} subtitle={text} />
                        ))}
                    </div>
                    <div className="mt-12 text-center">
                        <Link href="/animations" prefetch={false} className="group btn-smooth inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-foreground text-background text-sm font-semibold hover:bg-white">
                            <PendingLabel>Browse all clips <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" /></PendingLabel>
                        </Link>
                    </div>
                </div>
            </section>
        </main>
    );
}
