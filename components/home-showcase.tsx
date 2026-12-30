import { ALL_STAGED } from "@/lib/staged";
import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { CARD_GRID, CONTAINER } from "@/components/card-grid";
import { ClipCard, ClipGrid, clipLabel } from "@/components/clip-card";
import { ClipImage } from "@/components/clip-image";
import { ClipStage } from "@/components/clip-stage";
import { ClipVersions } from "@/components/clip-versions";
import { HeroVideo } from "@/components/hero-video";
import { HomeSearch } from "@/components/home-search";
import { LinkPending, PendingLabel } from "@/components/link-pending";
import { ShowcaseCount } from "@/components/showcase-count";
import { CompareBadge, MediaCard, ScoreBadge } from "@/components/media-card";
import { ReadyFrames } from "@/components/ready-frames";
import { animeHref } from "@/lib/featured-artists";
import type { ClipCardData, ClipDetail } from "@/app/type/sakugabooru";
import { isGone, type TrendingSeries } from "@/lib/sakuga";
import { groupSteps } from "@/lib/stage";

interface HomeShowcaseProps {
    clips: ClipCardData[];
    period: "week" | "month";
    series: (TrendingSeries & { count: number | null })[];
    /** Plan dont on montre les étapes. */
    making: ClipDetail | null;
}

function Section({ id, title, link, children }: { id?: string; title: string; link: { label: string; href: string }; children: ReactNode }) {
    return (
        <section id={id} className="pb-20 lg:pb-24">
            <div className={CONTAINER}>
                <div className="flex items-end justify-between gap-4 mb-8">
                    <h2 className="text-2xl md:text-3xl font-bold tracking-tight text-foreground">{title}</h2>
                    <Link href={link.href} prefetch={false} className="group inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">
                        <PendingLabel>{link.label} <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" /></PendingLabel>
                    </Link>
                </div>
                {children}
            </div>
        </section>
    );
}

function FeaturedClip({ clip, period }: { clip: ClipCardData; period: string }) {
    return (
        <Link
            href={`/clips/${clip.id}`}
            prefetch={false}
            className="group relative block lg:col-span-2 lg:row-span-2 aspect-video lg:aspect-auto overflow-hidden rounded-2xl border border-border bg-card transition-colors duration-200 hover:border-white/30"
        >
            <ClipImage frame={clip.frame} poster={clip.poster} alt={clipLabel(clip)} priority="first" />
            {clip.isVideo && <HeroVideo src={clip.videoSrc} />}
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-transparent" />
            <div className="absolute top-4 left-4 flex items-center gap-2">
                <span className="rounded-full bg-black/65 px-3 py-0.5 text-xs font-bold text-white">Top clip this {period}</span>
                {clip.score > 0 && <ScoreBadge score={clip.score} />}
                {clip.comparable && <CompareBadge />}
            </div>
            <div className="absolute inset-x-0 bottom-0 p-4 md:p-7 flex items-end justify-between gap-4">
                <div className="min-w-0">
                    <h2 className="text-xl md:text-3xl font-bold text-white truncate">{clip.title}</h2>
                    <p className="text-sm text-white/80 mt-1 truncate">{clip.animators || "Unknown animator"}</p>
                </div>
                <span className="hidden sm:inline-flex shrink-0 items-center gap-2 rounded-full border border-white/20 bg-black/65 px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-200 group-hover:border-white/40 group-hover:bg-black/85">
                    Watch clip
                    <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
                </span>
            </div>
            <LinkPending />
        </Link>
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
                <div className="lg:self-center">
                    <h2 id="making-title" className="text-2xl md:text-4xl font-bold tracking-tight text-foreground">How the Dandadan opening was drawn</h2>
                    <p className="mt-3 text-muted-foreground leading-relaxed">
                        Same shots, from the first drawings to what aired. Click a stage or hit Play all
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

export function HomeShowcase({ clips, period, series, making }: HomeShowcaseProps) {
    const featured = clips.find(c => c.isVideo) ?? clips[0];
    const others = clips.filter(c => c !== featured);
    const quickTags = [
        ...series.filter(({ name }) => name.length <= 24).slice(0, 3).map(({ name, tag }) => ({ label: name, tag })),
        { label: "Yutaka Nakamura", tag: "yutaka_nakamura" },
        { label: "Impact Frames", tag: "impact_frames" },
    ];

    return (
        <main>
            <ReadyFrames clips={[featured ?? null, ...others.slice(0, 2), ...series.map(({ clip }) => clip), ...others.slice(2)]} />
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

            <MakingOf clip={making} />

            {series.length > 0 && (
                <Section title="Popular anime right now" link={{ label: "More anime", href: "/anime" }}>
                    <div className={CARD_GRID}>
                        {series.map(({ tag, name, clip, count }) => (
                            <MediaCard
                                key={tag}
                                href={animeHref(tag)}
                                clip={clip}
                                alt={`${name} sakuga clips`}
                                title={name}
                                subtitle={count === null ? 'Browse clips' : `${count.toLocaleString("en-US")} clips`}
                            />
                        ))}
                    </div>
                </Section>
            )}

            {others.length > 2 && (
                <Section id="trending" title={`Trending this ${period}`} link={{ label: "Full ranking", href: period === "month" ? "/trending?period=month" : "/trending" }}>
                    <ClipGrid clips={others.slice(2)} />
                </Section>
            )}
        </main>
    );
}
