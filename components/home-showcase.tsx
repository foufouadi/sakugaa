import { ALL_STAGED } from "@/lib/staged";
import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowDown, ArrowRight } from "lucide-react";
import { CONTAINER } from "@/components/card-grid";
import { ClipCard, clipLabel } from "@/components/clip-card";
import { ClipImage } from "@/components/clip-image";
import { ClipStage } from "@/components/clip-stage";
import { ClipVersions } from "@/components/clip-versions";
import { CompareDemo } from "@/components/compare-demo";
import { FeedCards } from "@/components/feed-cards";
import { FrameDemo } from "@/components/frame-demo";
import { HeroVideo } from "@/components/hero-video";
import { HomeSearch } from "@/components/home-search";
import { LinkPending, PendingLabel } from "@/components/link-pending";
import { ShowcaseCount } from "@/components/showcase-count";
import { CompareBadge, ScoreBadge } from "@/components/media-card";
import { ReadyFrames } from "@/components/ready-frames";
import type { ClipCardData, ClipDetail } from "@/app/type/sakugabooru";
import { isGone, type TrendingSeries } from "@/lib/sakuga";
import { COMPARABLE } from "@/lib/comparable";
import { FRAME } from "@/lib/frame-rate";
import { groupSteps } from "@/lib/stage";

interface HomeShowcaseProps {
    clips: ClipCardData[];
    period: "week" | "month";
    /** Anime du moment : raccourcis sous la recherche, et couvertures du bloc des collections. */
    series: TrendingSeries[];
    /** Plan dont on montre les étapes. */
    making: ClipDetail | null;
}

function FeaturedClip({ clip, period }: { clip: ClipCardData; period: string }) {
    return (
        <div className="group relative lg:col-span-2 lg:row-span-2 aspect-video lg:aspect-auto overflow-hidden rounded-2xl border border-border bg-card transition-colors duration-200 hover:border-white/30">
            <Link href={`/clips/${clip.id}`} prefetch={false} aria-label={clipLabel(clip)} className="absolute inset-0">
                <ClipImage frame={clip.frame} poster={clip.poster} alt={clipLabel(clip)} priority="first" />
                {clip.isVideo && <HeroVideo src={clip.videoSrc} />}
                <span className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-transparent" />
                <LinkPending />
            </Link>
            <div className="pointer-events-none absolute top-4 left-4 flex items-center gap-2">
                <span className="rounded-full bg-black/65 px-3 py-0.5 text-xs font-bold text-white">Top clip this {period}</span>
                {clip.score > 0 && <ScoreBadge score={clip.score} />}
                {clip.comparable && <CompareBadge />}
            </div>
            <div className="pointer-events-none absolute inset-x-0 bottom-0 p-4 md:p-7 flex items-end justify-between gap-4">
                <div className="min-w-0">
                    <h2 className="text-xl md:text-3xl font-bold text-white truncate">{clip.title}</h2>
                    <p className="text-sm text-white/80 mt-1 truncate">{clip.animators || "Unknown animator"}</p>
                </div>
                <Link href="/for-you" prefetch={false} className="btn-smooth pointer-events-auto inline-flex shrink-0 items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-black hover:bg-white/90 md:px-6 md:py-3">
                    <PendingLabel>Start scrolling <ArrowDown className="w-4 h-4" aria-hidden="true" /></PendingLabel>
                </Link>
            </div>
        </div>
    );
}

const DATA = 'https://www.sakugabooru.com/data';
/** Plan choisi à la main, court et léger. Son calage est dans lib/known-matches.ts. */
export const COMPARISON = {
    href: '/clips/308743?compare=1',
    title: 'Chainsaw Man Shikaku-hen',
    animators: 'Daniel Kim, Sota Shigetsugu',
    left: { label: 'Finished animation', src: `${DATA}/2ec70cc6dd531a73126b65038ddd19e7.mp4`, poster: '/api/frame/2ec70cc6dd531a73126b65038ddd19e7.mp4?t=2.774' },
    right: { label: 'Drawings', src: `${DATA}/b95f266b0d1f863e43f967653b51ff0c.mp4`, poster: '/api/frame/b95f266b0d1f863e43f967653b51ff0c.mp4?t=0.021' },
};
/** Faux si l'un des deux clips a été retiré du site. */
export const hasComparison = () => !isGone(COMPARISON.left.src) && !isGone(COMPARISON.right.src);

/** Un plan à parcourir sans quitter l'accueil. Le titre parle de ce clip-là : à changer avec FEATURED (lib/staged.ts). */
function MakingOf({ clip }: { clip: ClipDetail | null }) {
    const groups = groupSteps(clip?.versions ?? []);
    const current = clip?.rating === 's' && groups.length > 0 && clip.versions.find(version => version.id === clip.id);
    if (!clip || !current) return null;
    return (
        <section aria-labelledby="making-title" className="pb-20 lg:pb-24">
            <ShowcaseCount className={`${CONTAINER} grid grid-cols-1 gap-8 lg:grid-cols-3 lg:gap-10`}>
                <div className="lg:order-last lg:self-center">
                    <h2 id="making-title" className={heading}>How the Dandadan opening was drawn</h2>
                    <p className="mt-3 text-muted-foreground leading-relaxed">
                        From the first drawings to what aired, click a stage or hit Play all
                    </p>
                    <Link href={ALL_STAGED} data-count="more" prefetch={false} className="group btn-smooth mt-6 inline-flex items-center gap-2 px-6 py-3 rounded-full bg-foreground text-background text-sm font-semibold hover:bg-white">
                        <PendingLabel>650 more like this <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" /></PendingLabel>
                    </Link>
                    <p className="mt-6 text-sm text-muted-foreground">
                        On screen: <Link href={`/clips/${clip.id}`} data-count="clip" prefetch={false} className="text-foreground underline decoration-white/30 underline-offset-4 hover:decoration-white">{clip.title}</Link>{clip.animators && `, ${clip.animators}`}
                    </p>
                </div>
                <div className="min-w-0 lg:col-span-2">
                    <ClipStage guest groups={groups} current={current} title={clipLabel(clip)} start={{}} credits={undefined} />
                    <ClipVersions hidden versions={clip.versions} currentId={clip.id} />
                </div>
            </ShowcaseCount>
        </section>
    );
}

const cta = "group btn-smooth mt-6 inline-flex items-center gap-2 px-6 py-3 rounded-full bg-foreground text-background text-sm font-semibold hover:bg-white";
const heading = "text-2xl md:text-4xl font-bold tracking-tight text-foreground";
const arrow = <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />;

/** Texte d'un côté, exemple de l'autre ; « flip » met le texte à droite sur un grand écran. */
function Feature({ id, title, text, flip = false, link, children }: { id: string; title: string; text: string; flip?: boolean; link: { label: string; href: string }; children: ReactNode }) {
    return (
        <section aria-labelledby={id} className="pb-20 lg:pb-24">
            <div className={`${CONTAINER} grid grid-cols-1 gap-8 lg:grid-cols-3 lg:gap-10`}>
                <div className={`lg:self-center ${flip ? 'lg:order-last' : ''}`}>
                    <h2 id={id} className={heading}>{title}</h2>
                    <p className="mt-3 text-muted-foreground leading-relaxed">{text}</p>
                    <Link href={link.href} prefetch={false} className={cta}><PendingLabel>{link.label} {arrow}</PendingLabel></Link>
                </div>
                <div className="min-w-0 lg:col-span-2">{children}</div>
            </div>
        </section>
    );
}

const credit = "mt-3 text-sm text-muted-foreground";

function Comparator() {
    if (!hasComparison()) return null;
    return (
        <Feature id="compare-title" title="See how it was drawn" text="The finished shot next to its drawings, always in sync" link={{ label: 'Compare more clips', href: `/animations?search=${COMPARABLE}&sort=top` }}>
            <CompareDemo href={COMPARISON.href} title={COMPARISON.title} left={COMPARISON.left} right={COMPARISON.right} />
            <p className={credit}>{COMPARISON.title}, {COMPARISON.animators}</p>
        </Feature>
    );
}

/** Un combat choisi à la main. « at » : une image par dessin, car chacun reste deux ou trois images à l'écran. */
const STUDY = { id: 206022, file: 'f3977f8df7516bf3787b666e0346fb6e.mp4', title: 'Naruto Shippuuden', animators: 'Yoshimichi Kameda', at: [25, 29, 32, 35, 39, 41, 43, 46] };
/** Milieu de l'image, en secondes : au bord, on aurait parfois sa voisine. */
const middleOf = (frame: number) => ((frame - 0.5) * FRAME).toFixed(3);

function FrameByFrame() {
    if (isGone(`${DATA}/${STUDY.file}`)) return null;
    return (
        <Feature id="frames-title" title="Stop on any frame" text="Go one frame at a time, and save the one you want to draw" link={{ label: 'Try it on this clip', href: `/clips/${STUDY.id}?t=${middleOf(STUDY.at[4]!)}` }}>
            <FrameDemo title={STUDY.title} poster={`/api/proxy/preview/${STUDY.file.replace('.mp4', '.jpg')}`} frames={STUDY.at.map(number => ({ number, src: `/api/frame/${STUDY.file}?t=${middleOf(number)}` }))} />
            <p className={credit}>{STUDY.title}, {STUDY.animators}</p>
        </Feature>
    );
}

/** Le fil, avec des clips du moment pour commencer. */
function ForYou({ clips }: { clips: ClipCardData[] }) {
    if (!clips.length) return null;
    return (
        <Feature flip id="for-you-title" title="Don't know what to watch?" text="Just scroll, clips play one after another and it gets closer to what you like as you go" link={{ label: 'Open For you', href: '/for-you' }}>
            <FeedCards clips={clips} />
        </Feature>
    );
}

const FAN = ['-rotate-6 -translate-x-[38%]', 'rotate-6 translate-x-[38%]', 'z-10 scale-110'];

/** Garder et ranger ses clips. */
function Collections({ clips }: { clips: ClipCardData[] }) {
    return (
        <section aria-labelledby="collections-title" className="pb-20 lg:pb-24">
            <div className={CONTAINER}>
                <div className="grid grid-cols-1 items-center gap-10 overflow-hidden rounded-3xl border border-border bg-card p-6 md:p-12 lg:grid-cols-2">
                    <div>
                        <h2 id="collections-title" className={heading}>Keep the good ones</h2>
                        <p className="mt-3 max-w-md text-muted-foreground leading-relaxed">Save clips and sort them into collections, no account needed. Only you see them, until you share one</p>
                        <Link href="/profile" prefetch={false} className={cta}><PendingLabel>Make a collection {arrow}</PendingLabel></Link>
                    </div>
                    {clips.length === FAN.length && (
                        <div aria-hidden="true" className="relative mx-auto h-40 w-full max-w-md sm:h-52">
                            {clips.map((clip, i) => (
                                <div key={clip.id} className={`absolute inset-0 m-auto aspect-video w-1/2 overflow-hidden rounded-2xl border border-white/20 bg-card shadow-[0_16px_40px_rgba(0,0,0,0.5)] ${FAN[i]}`}>
                                    <ClipImage frame={clip.frame} poster={clip.poster} alt="" />
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </section>
    );
}

export function HomeShowcase({ clips, period, series, making }: HomeShowcaseProps) {
    const featured = clips.find(c => c.isVideo) ?? clips[0];
    const others = clips.filter(c => c !== featured);
    const toScroll = others.slice(2).filter(clip => clip.isVideo && !clip.explicit).slice(0, 4);
    const covers = series.map(({ clip }) => clip).filter(clip => !clip.explicit);
    const quickTags = [
        ...series.filter(({ name }) => name.length <= 24).slice(0, 3).map(({ name, tag }) => ({ label: name, tag })),
        { label: "Yutaka Nakamura", tag: "yutaka_nakamura" },
        { label: "Impact Frames", tag: "impact_frames" },
    ];

    return (
        <main>
            <ReadyFrames clips={[featured ?? null, ...others.slice(0, 2), ...toScroll, ...covers]} />
            <section className="pt-32 pb-9">
                <div className={`${CONTAINER} text-center`}>
                    <h1 className="text-3xl sm:text-5xl font-bold tracking-[-0.03em] text-foreground max-w-3xl mx-auto leading-[1.08]">
                        Discover the best anime animation scenes
                    </h1>
                    <p className="text-sm sm:text-base text-muted-foreground mt-2.5 mb-6 max-w-xl mx-auto">
                        Search 100,000+ sakuga clips by anime, animator, or technique.{' '}
                        {/* Google recopiait cette ligne et les raccourcis de recherche dans ses résultats. */}
                        <span data-nosnippet=""><Link href="/sakuga" prefetch={false} className="whitespace-nowrap text-foreground underline decoration-white/30 underline-offset-4 hover:decoration-white">New to sakuga?</Link></span>
                    </p>
                    <HomeSearch size="large" centered quickTags={quickTags} />
                </div>
            </section>

            {featured && (
                <section className="pb-20 lg:pb-24">
                    <div className={`${CONTAINER} grid grid-cols-1 lg:grid-cols-3 lg:grid-rows-2 gap-6 lg:gap-8 2xl:gap-12 lg:h-[clamp(440px,70vh,860px)]`}>
                        <FeaturedClip clip={featured} period={period} />
                        {others.slice(0, 2).map(clip => (
                            <ClipCard key={clip.id} clip={clip} priority="soon" className="aspect-video lg:aspect-auto" />
                        ))}
                    </div>
                </section>
            )}

            <Comparator />

            <ForYou clips={toScroll} />

            <FrameByFrame />

            <MakingOf clip={making} />

            <Collections clips={covers} />
        </main>
    );
}
