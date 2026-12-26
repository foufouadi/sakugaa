import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Calendar, Clapperboard, ExternalLink, Star, User } from 'lucide-react';
import { CONTAINER } from '@/components/card-grid';
import { BackLink } from '@/components/back-link';
import { clipLabel } from '@/components/clip-card';
import { ClipImageViewer } from '@/components/clip-image-viewer';
import { ClipPlayer } from '@/components/clip-player';
import { MoreFrom } from '@/components/more-from';
import { ClipTags } from '@/components/clip-tags';
import { ClipVersions, CompareButton, CompareInvite } from '@/components/clip-versions';
import { Comments } from '@/components/comments';
import { FavoriteButton } from '@/components/favorite-button';
import { ShareButton } from '@/components/share-button';
import { DownloadButton } from '@/components/download-button';
import { PrepareFrames } from '@/components/prepare-frames';
import { animeHref, artistHref } from '@/lib/featured-artists';
import { playerLink, readPlayerStart } from '@/lib/player-link';
import { imageUrl } from '@/lib/proxy';
import { bothStages } from '@/lib/stage';
import { getClip, getCredits, getMoreFrom, prettyTag } from '@/lib/sakuga';
import type { ClipCardData, ClipDetail } from '@/app/type/sakugabooru';

export const dynamic = 'force-dynamic';

interface PageProps {
    params: Promise<{ id: string }>;
    searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function describe(clip: ClipDetail) {
    const techniques = clip.tags
        .filter(t => t.type === 'general' && !['animated', 'presumed'].includes(t.name))
        .slice(0, 5).map(t => t.name.replace(/_/g, ' '));
    const by = clip.animators ? ` animated by ${clip.animators}` : '';
    const features = techniques.length ? ` Features ${techniques.join(', ')}.` : '';
    return `Watch this ${clip.title} sakuga cut${by}.${features}`;
}

export async function generateMetadata({ params, searchParams }: PageProps): Promise<Metadata> {
    const clip = await getClip((await params).id);
    if (!clip) return { title: 'Clip not found', robots: { index: false } };

    const title = `${clipLabel(clip)} sakuga`;
    const description = describe(clip);
    const url = `/clips/${clip.id}`;
    // Lien vers un instant précis : l'aperçu montre cet instant, et garde l'adresse complète.
    const start = readPlayerStart(await searchParams);
    const moment = start.time ?? start.loop?.from;
    const image = clip.frame ? `${clip.frame}${moment === undefined ? '' : `?t=${moment.toFixed(3)}`}` : clip.poster;
    const ogImages = image ? [{ url: image }] : undefined;
    return {
        title,
        description,
        alternates: { canonical: url },
        openGraph: {
            title,
            description,
            url: playerLink(clip.id, start),
            siteName: 'Sakugaa',
            type: clip.isVideo ? 'video.other' : 'website',
            ...(ogImages && { images: ogImages }),
            // Discord montre la première image de la vidéo s'il en reçoit une : pas celle qu'on partage.
            ...(clip.ext === 'mp4' && moment === undefined && { videos: [{ url: clip.videoSrc, type: 'video/mp4', width: clip.width, height: clip.height }] }),
        },
        twitter: {
            card: 'summary_large_image',
            title,
            description,
            ...(image && { images: [image] }),
        },
    };
}

const formatDate = (timestamp: number) =>
    new Date(timestamp * 1000).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });

const isLink = (source: string) => /^https?:\/\//i.test(source);

export default async function ClipPage({ params, searchParams }: PageProps) {
    const clip = await getClip((await params).id);
    if (!clip) notFound();
    const start = readPlayerStart(await searchParams);

    const artists = clip.tags.filter(t => t.type === 'artist' && t.name !== 'artist_unknown');
    const series = clip.tags.filter(t => t.type === 'copyright');
    const mainSeries = series.find(t => !t.name.endsWith('_series')) ?? series[0];
    // Chaque animateur crédité a ses suggestions ; sans aucun, ce sont celles de la série.
    const relatedTags = artists.length ? artists.map(a => a.name) : series.slice(0, 1).map(t => t.name);
    const [related, credits] = await Promise.all([
        relatedTags[0] ? getMoreFrom(clip, relatedTags[0]).catch(() => []) : [],
        clip.isVideo ? getCredits(clip.id, artists.map(a => a.name)).catch(() => []) : [],
    ]);
    const playerCredits = credits.map(({ from, to, artists: names }) => ({ from, to, people: names.map(name => ({ name: prettyTag(name), href: artistHref(name) })) }));

    // Celle du lecteur est demandée tout de suite par le navigateur.
    const laterFrames = [...new Set([...clip.versions.map(v => v.frame), ...related.map(c => c.frame)])].filter(frame => frame && frame !== clip.frame);

    const posterUrl = clip.poster
        ? (clip.poster.startsWith('http') ? clip.poster : `https://sakugaa.com${clip.poster}`)
        : undefined;

    const jsonLd = clip.isVideo && {
        '@context': 'https://schema.org',
        '@type': 'VideoObject',
        name: clipLabel(clip),
        description: describe(clip),
        ...(posterUrl && { thumbnailUrl: posterUrl }),
        uploadDate: new Date(clip.createdAt * 1000).toISOString(),
        contentUrl: clip.videoSrc,
    };

    // Seulement ce qu'il faut pour réafficher la carte.
    const card: ClipCardData = {
        id: clip.id, title: clip.title, animators: clip.animators, score: clip.score, isVideo: clip.isVideo,
        videoSrc: clip.videoSrc, frame: clip.frame, poster: clip.poster, explicit: clip.explicit, comparable: clip.versions.length > 1,
    };

    return (
        <main className="min-h-screen bg-background text-foreground">
            <PrepareFrames frames={laterFrames} />
            {jsonLd && (
                <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
            )}

            <div className={`${CONTAINER} pt-28 pb-16`}>
                <BackLink href="/animations">Back to collection</BackLink>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 lg:gap-10 mt-6">
                    <div className="lg:col-span-2 space-y-8 min-w-0">
                        <div className="space-y-4">
                            <div className="rounded-2xl overflow-hidden bg-black border border-border">
                                {clip.isVideo ? (
                                    <ClipPlayer primary key={clip.id} clipId={clip.id} start={start} src={clip.videoSrc} poster={clip.frame || clip.poster} width={clip.width} height={clip.height} title={clipLabel(clip)} credits={playerCredits} />
                                ) : (
                                    <ClipImageViewer src={clip.imageSrc} fullSrc={imageUrl(clip.fileUrl) || clip.imageSrc} alt={clipLabel(clip)} width={clip.width} height={clip.height} />
                                )}
                            </div>
                            {clip.versions.length > 0 && <CompareInvite versions={clip.versions} currentId={clip.id} />}
                        </div>

                        <div className="flex flex-wrap justify-between items-start gap-6">
                            <div className="min-w-0">
                                <h1 className="text-2xl md:text-4xl font-bold tracking-tight text-foreground">{clip.title}</h1>
                                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-3 text-sm text-muted-foreground">
                                    {clip.rating === 'e' && (
                                        <span className="px-2 py-0.5 rounded-full bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs font-bold">
                                            18+
                                        </span>
                                    )}
                                    <span className="flex items-center gap-1.5 font-medium text-foreground">
                                        <Star className="w-4 h-4 text-amber-400 fill-amber-400" aria-hidden="true" />
                                        {clip.score} points
                                    </span>
                                    <span>{clip.width}×{clip.height}</span>
                                    <span>{clip.ext.toUpperCase()}</span>
                                    <span>{(clip.fileSize / 1e6).toFixed(1)} MB</span>
                                </div>
                            </div>
                            <div className="flex flex-wrap gap-2">
                                {clip.versions.length > 0 && !bothStages(clip.versions) && <CompareButton />}
                                <FavoriteButton clip={card} />
                                <ShareButton clipId={clip.id} title={clipLabel(clip)} isVideo={clip.isVideo} />
                                <DownloadButton fileUrl={clip.fileUrl} clipId={clip.id} fileSize={clip.fileSize} ext={clip.ext} />
                            </div>
                        </div>

                        {clip.versions.length > 0 && <ClipVersions versions={clip.versions} currentId={clip.id} />}

                        <section aria-label="Tags">
                            <ClipTags tags={clip.tags} />
                        </section>

                        <Comments key={clip.id} clipId={clip.id} />
                    </div>

                    <aside className="bg-card border border-border rounded-2xl p-6 md:p-7 h-fit lg:sticky lg:top-24">
                        <h2 className="text-lg font-bold text-foreground pb-4 mb-6 border-b border-border">Clip details</h2>
                        <dl className="space-y-6">
                            <div className="flex items-start gap-4">
                                <User size={20} className="text-muted-foreground mt-0.5 shrink-0" aria-hidden="true" />
                                <div className="min-w-0">
                                    <dt className="text-sm text-muted-foreground mb-1">{artists.length > 1 ? 'Animators' : 'Animator'}{clip.presumed && ' (presumed)'}</dt>
                                    <dd className="font-semibold text-foreground">
                                        {artists.length === 0 && 'Unknown'}
                                        {artists.map((a, i) => (
                                            <span key={a.name}>
                                                {i > 0 && ', '}
                                                <Link href={artistHref(a.name)} prefetch={false} className="underline decoration-white/30 underline-offset-4 hover:text-white">{prettyTag(a.name)}</Link>
                                            </span>
                                        ))}
                                    </dd>
                                </div>
                            </div>
                            {series.length > 0 && (
                                <div className="flex items-start gap-4">
                                    <Clapperboard size={20} className="text-muted-foreground mt-0.5 shrink-0" aria-hidden="true" />
                                    <div className="min-w-0">
                                        <dt className="text-sm text-muted-foreground mb-1">Series</dt>
                                        <dd className="font-semibold text-foreground">{mainSeries ? <Link href={animeHref(mainSeries.name)} prefetch={false} className="underline decoration-white/30 underline-offset-4 hover:text-white">{clip.title}</Link> : clip.title}{clip.source && !isLink(clip.source) && <span className="font-normal text-muted-foreground"> {clip.source}</span>}</dd>
                                    </div>
                                </div>
                            )}
                            <div className="flex items-start gap-4">
                                <Calendar size={20} className="text-muted-foreground mt-0.5 shrink-0" aria-hidden="true" />
                                <div className="min-w-0">
                                    <dt className="text-sm text-muted-foreground mb-1">Added</dt>
                                    <dd className="font-semibold text-foreground">{formatDate(clip.createdAt)}</dd>
                                    <dd className="text-sm text-muted-foreground truncate">by {clip.uploader}</dd>
                                </div>
                            </div>
                        </dl>
                        {/* La source d'origine s'ajoute au lien Sakugabooru, elle ne le remplace pas. */}
                        <div className="flex flex-col gap-3 mt-8">
                            {[
                                ...(isLink(clip.source) ? [{ href: clip.source, label: 'View original source' }] : []),
                                { href: `https://www.sakugabooru.com/post/show/${clip.id}`, label: 'View on Sakugabooru' },
                            ].map(({ href, label }) => (
                                <a
                                    key={label}
                                    href={href}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="group btn-smooth flex items-center justify-center gap-2 w-full py-3 rounded-full text-sm font-medium border border-border bg-surface-muted text-foreground hover:border-white/35 hover:bg-white/[0.06]"
                                >
                                    <ExternalLink size={16} className="transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
                                    {label}
                                </a>
                            ))}
                        </div>
                    </aside>
                </div>

                {(related.length > 0 || relatedTags.length > 1) && (
                    <MoreFrom key={clip.id} clipId={clip.id} tags={relatedTags.map(name => ({ tag: name, name: prettyTag(name) }))} first={related} />
                )}
            </div>
        </main>
    );
}
