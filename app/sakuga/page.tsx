import type { Metadata } from 'next';
import Link from 'next/link';
import { CONTAINER } from '@/components/card-grid';
import { ClipGrid } from '@/components/clip-card';
import { ReadyFrames } from '@/components/ready-frames';
import { getClips, SAFE_TAGS } from '@/lib/sakuga';

export const dynamic = 'force-dynamic';

const title = 'What is sakuga? Anime animation explained';
const description = 'Sakuga is the moment an anime’s animation really stands out. What the word means, how to spot it, and clips to watch frame by frame.';

export const metadata: Metadata = {
    title,
    description,
    alternates: { canonical: '/sakuga' },
    openGraph: { title, description, url: '/sakuga', siteName: 'Sakugaa', type: 'article', locale: 'en_US' },
};

/** Ce qu'on remarque dans un beau plan, avec l'étiquette de Sakugabooru qui le montre. */
const SIGNS = [
    { tag: 'smears', name: 'Smears', text: 'A drawing is stretched or doubled, so a fast move reads as speed.' },
    { tag: 'impact_frames', name: 'Impact frames', text: 'A few stark, high-contrast drawings flash by when a blow lands.' },
    { tag: 'effects', name: 'Effects', text: 'Fire, smoke, water and explosions, drawn by hand with their own shapes and rhythm.' },
    { tag: 'debris', name: 'Debris', text: 'Rocks and fragments fly apart and give a hit its weight.' },
    { tag: 'background_animation', name: 'Background animation', text: 'The scenery itself is drawn and moves, often to follow a sweeping camera.' },
    { tag: 'character_acting', name: 'Character acting', text: 'Small gestures and expressions that show who a character is, without any fight.' },
];

const link = 'text-foreground underline decoration-white/30 underline-offset-4 hover:decoration-white';
const heading = 'text-2xl md:text-3xl font-bold tracking-tight text-foreground';

export default async function SakugaPage() {
    const clips = await getClips(`order:score animated ${SAFE_TAGS}`, 1, 6, 86_400).catch(() => []);

    return (
        <main className="min-h-screen bg-background text-foreground">
            <div className={`${CONTAINER} pt-32 pb-20`}>
                <div className="max-w-2xl">
                    <h1 className="text-4xl md:text-6xl font-bold tracking-tight leading-[1.05]">What is sakuga?</h1>
                    <div className="mt-8 space-y-5 text-lg text-muted-foreground leading-relaxed">
                        <p>
                            <strong className="text-foreground">Sakuga</strong> (作画) is a Japanese word for the drawing of animation.
                            Among anime fans, it means a moment where the animation really stands out: movement that is
                            richer, bolder or more personal than in the rest of the episode.
                        </p>
                        <p>
                            It is often a fight or an explosion, but it can just as well be someone tying their hair or
                            walking home. What matters is that you can feel a person drawing it.
                        </p>
                    </div>

                    <h2 className={`${heading} mt-14`}>How to spot it</h2>
                    <ul className="mt-6 space-y-4 text-muted-foreground leading-relaxed">
                        {SIGNS.map(({ tag, name, text }) => (
                            <li key={tag}>
                                <Link href={`/animations?search=${tag}`} prefetch={false} className={`${link} font-semibold`}>{name}</Link>
                                <span>: {text}</span>
                            </li>
                        ))}
                    </ul>

                    <h2 className={`${heading} mt-14`}>From drawing to screen</h2>
                    <p className="mt-6 text-muted-foreground leading-relaxed">
                        An animator first draws the key poses of a movement, called <em>genga</em>. The drawings that
                        fill the gaps, the in-betweens, come next, then colour. Some clips on Sakugaa come with those
                        first drawings: <Link href="/clips/308743?compare=1" prefetch={false} className={link}>compare a
                        finished cut with its drawings</Link>, frame by frame.
                    </p>

                    <h2 className={`${heading} mt-14`}>Animators people watch for</h2>
                    <p className="mt-6 text-muted-foreground leading-relaxed">
                        Fans often follow the animator more than the show.{' '}
                        <Link href="/artists/yutaka-nakamura" prefetch={false} className={link}>Yutaka Nakamura</Link> is known
                        for fights where the ground bursts into cubes, and{' '}
                        <Link href="/artists/ichiro-itano" prefetch={false} className={link}>Ichiro Itano</Link> for swarms of
                        missiles twisting around the camera, nicknamed the Itano circus. You can browse{' '}
                        <Link href="/artists" prefetch={false} className={link}>popular animators</Link> or{' '}
                        <Link href="/animations" prefetch={false} className={link}>all clips</Link>.
                    </p>
                </div>

                {clips.length > 0 && (
                    <section className="mt-20">
                        <h2 className={`${heading} mb-8`}>Some of the best-rated sakuga clips</h2>
                        <ReadyFrames clips={clips} />
                        <ClipGrid clips={clips} />
                    </section>
                )}
            </div>
        </main>
    );
}
