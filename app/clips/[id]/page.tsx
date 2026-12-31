import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Calendar, Clapperboard, ExternalLink, Star, User, type LucideIcon } from 'lucide-react';
import { AddTags } from '@/components/add-tags';
import { CONTAINER } from '@/components/card-grid';
import { BackLink } from '@/components/back-link';
import { ClipGrid, clipLabel } from '@/components/clip-card';
import { ClipListNav } from '@/components/clip-list';
import { ClipImageViewer } from '@/components/clip-image-viewer';
import { ClipPlayer } from '@/components/clip-player';
import { MoreFrom } from '@/components/more-from';
import { ClipStage } from '@/components/clip-stage';
import { ClipParts } from '@/components/clip-parts';
import { ClipTags } from '@/components/clip-tags';
import { ClipVersions, CompareButton, CompareInvite } from '@/components/clip-versions';
import { Comments } from '@/components/comments';
import { FavoriteButton } from '@/components/favorite-button';
import { LikeButton } from '@/components/like-button';
import { JsonLd, Trail } from '@/components/json-ld';
import { ShareButton } from '@/components/share-button';
import { DownloadButton } from '@/components/download-button';
import { PrepareFrames } from '@/components/prepare-frames';
import { RemoveClip } from '@/components/remove-clip';
import { RecordWatched } from '@/components/watched';
import { mergeCredits, timedUntil } from '@/lib/credits';
import { animeHref, artistHref } from '@/lib/featured-artists';
import { playerLink, readPlayerStart } from '@/lib/player-link';
import { isPostId } from '@/lib/posts';
import { toTag } from '@/lib/pretty-tag';
import { bothStages, groupSteps } from '@/lib/stage';
import { studioRows } from '@/lib/clip-tags';
import { clipSeason } from '@/lib/season';
import { getAddedTags, getCredits, getMoreFrom, prettyTag } from '@/lib/sakuga';
import { getAnyClip, getLinked } from '@/lib/visitor-clips';
import type { ClipCardData, ClipDetail } from '@/app/type/sakugabooru';

export const dynamic = 'force-dynamic';

interface PageProps {
    params: Promise<{ id: string }>;
    searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/** Une ligne des détails. L'icône est dans le titre : une liste de ce type n'accepte rien d'autre autour. */
function Detail({ icon: Icon, label, children }: { icon: LucideIcon; label: string; children: React.ReactNode }) {
    return (
        <div className="relative pl-9">
            <dt className="text-sm text-muted-foreground mb-1">
                <Icon size={20} className="absolute left-0 top-0.5" aria-hidden="true" />
                {label}
            </dt>
            {children}
        </div>
    );
}

/** Les animateurs du clip, vers leur page. */
function People({ people }: { people: { name: string; href?: string | undefined }[] }) {
    return people.map(({ name, href }, i) => (
        <span key={name}>
            {i > 0 && ', '}
            {href ? <Link href={href} prefetch={false} className="font-semibold text-foreground underline decoration-white/30 underline-offset-4 hover:text-white">{name}</Link> : name}
        </span>
    ));
}

const describe = (clip: ClipDetail) => `${clip.title} scene${clip.animators ? ` animated by ${clip.animators}` : ''}`;

export async function generateMetadata({ params, searchParams }: PageProps): Promise<Metadata> {
    const clip = await getAnyClip((await params).id);
    if (!clip) return { title: 'Clip not found', robots: { index: false } };

    const title = `${clipLabel(clip)} sakuga`;
    const description = describe(clip);
    const url = `/clips/${clip.id}`;
    // Lien vers un instant précis : l'aperçu montre cet instant, et garde l'adresse complète.
    const start = readPlayerStart(await searchParams);
    const moment = start.time ?? start.loop?.from;
    const image = clip.frame ? `${clip.frame}${moment === undefined ? '' : `?t=${moment.toFixed(3)}`}` : clip.imageSrc;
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
    const clip = await getAnyClip((await params).id);
    if (!clip) notFound();
    const start = readPlayerStart(await searchParams);

    /** Proposé par un visiteur : le site l'héberge lui-même, et Sakugabooru ne le connaît pas. */
    const posted = isPostId(clip.id);
    const all = getAddedTags();
    const timed = all.parts;
    const own = all.byClip.get(clip.id) ?? [];
    // Le studio d'une saison vaut pour tous ses clips.
    const studios = studioRows(all, clip.tags.map(tag => tag.name), clip.source).filter(studio => !own.some(({ tag }) => tag === studio.tag));
    const added = [...own, ...studios];
    const parts = timed.get(clip.id) ?? [];
    const artists = clip.tags.filter(t => t.type === 'artist' && t.name !== 'artist_unknown');
    // Ajoutés par les visiteurs, dans les étiquettes ou sur un passage : Sakugabooru ne les connaît pas forcément, ils mènent donc à la recherche.
    const credited = new Set(artists.map(artist => artist.name));
    const others = [...new Set([...added.filter(({ kind }) => kind === 'animator').map(({ tag }) => tag), ...parts.map(part => part.artist)])].filter(tag => !credited.has(tag));
    const personHref = (tag: string) => (credited.has(tag) ? artistHref(tag) : `/animations?${new URLSearchParams({ search: tag })}`);
    const people: { name: string; href?: string | undefined }[] = posted
        ? clip.animators.split(', ').filter(Boolean).map(name => {
            const tag = artists.find(artist => artist.name === toTag(name))?.name;
            return { name, href: tag ? artistHref(tag) : personHref(toTag(name)) };
        })
        : [...credited, ...others].map(tag => ({ name: prettyTag(tag), href: personHref(tag) }));
    const series = clip.tags.filter(t => t.type === 'copyright');
    const mainSeries = series.find(t => !t.name.endsWith('_series')) ?? series[0];
    // Chaque animateur crédité a ses suggestions ; sans aucun, ce sont celles de la série.
    const relatedTags = artists.length ? artists.map(a => a.name) : series.slice(0, 1).map(t => t.name);
    // Son anime en dernier choix, avec toutes ses saisons.
    const wholeSeries = series.find(t => t.name.endsWith('_series')) ?? mainSeries;
    const choices = [...new Set([...relatedTags, ...(wholeSeries ? [wholeSeries.name] : [])])].map(tag => ({ tag, name: prettyTag(tag).replace(/ Series$/, '') }));
    const [related, credits, linked] = await Promise.all([
        relatedTags[0] ? getMoreFrom(clip, relatedTags[0]).catch(() => []) : [],
        clip.isVideo && !posted ? getCredits(clip.id, artists.map(a => a.name)).catch(() => []) : [],
        getLinked(clip).catch(() => []),
    ]);
    const timings = mergeCredits(credits, parts);
    const playerCredits = timings.map(({ from, to, artists: names }) => ({ from, to, people: names.map(name => ({ name: prettyTag(name), href: personHref(name) })) }));

    // Celle du lecteur est demandée tout de suite par le navigateur.
    const laterFrames = [...new Set([...clip.versions.map(v => v.frame), ...linked.map(c => c.frame), ...related.map(c => c.frame)])].filter(frame => frame && frame !== clip.frame);

    /** Rangé dans son anime, sinon chez son animateur. */
    const shelf: [string, string][] = mainSeries ? [['Anime', '/anime'], [prettyTag(mainSeries.name), animeHref(mainSeries.name)]]
        : artists[0] ? [['Animators', '/artists'], [prettyTag(artists[0].name), artistHref(artists[0].name)]] : [];

    // Seulement ce qu'il faut pour réafficher la carte.
    const card: ClipCardData = {
        id: clip.id, title: clip.title, animators: clip.animators, score: clip.score, isVideo: clip.isVideo,
        videoSrc: clip.videoSrc, frame: clip.frame, poster: clip.poster, explicit: clip.explicit, comparable: clip.versions.length > 1,
    };

    /** Assez d'étapes : l'écran de la page les montre toutes. */
    const steps = groupSteps(clip.versions);
    const staged = steps.length > 0 && clip.versions.find(version => version.id === clip.id);

    return (
        <main className="min-h-screen bg-background text-foreground">
            <PrepareFrames frames={laterFrames} />
            {/* Un clip 18+ ne laisse pas de trace sur un ordinateur partagé. */}
            {!clip.explicit && <RecordWatched clip={card} />}
            {clip.isVideo && (
                <JsonLd
                    data={{
                        '@type': 'VideoObject',
                        name: clipLabel(clip),
                        description: describe(clip),
                        thumbnailUrl: new URL(clip.frame || clip.poster, 'https://sakugaa.com').href,
                        uploadDate: new Date(clip.createdAt * 1000).toISOString(),
                        contentUrl: new URL(clip.videoSrc, 'https://sakugaa.com').href,
                    }}
                />
            )}
            {shelf.length > 0 && <Trail steps={[...shelf, [clipLabel(clip)]]} />}

            <div className={`${CONTAINER} pt-28 pb-16`}>
                {/* Hauteur des boutons, gardée même sans eux : ils arrivent après la page. */}
                <div className="flex min-h-10 items-center justify-between gap-4">
                    <BackLink href="/animations"><span>Back<span className="hidden sm:inline"> to collection</span></span></BackLink>
                    <ClipListNav clipId={clip.id} label={clip.title} others={related.map(({ id, title }) => ({ id, label: title }))} />
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 lg:grid-rows-[auto_1fr] gap-8 lg:gap-10 mt-4">
                    <div className="lg:col-span-2 space-y-8 min-w-0">
                        <div className="space-y-4">
                            {staged ? <ClipStage key={clip.id} groups={steps} current={staged} title={clipLabel(clip)} start={start} credits={playerCredits} /> : <div className="rounded-2xl overflow-hidden bg-black border border-border">
                                {clip.isVideo ? (
                                    <ClipPlayer primary key={clip.id} clipId={clip.id} start={start} src={clip.videoSrc} poster={clip.frame || clip.poster} width={clip.width} height={clip.height} title={clipLabel(clip)} credits={playerCredits} />
                                ) : (
                                    <ClipImageViewer src={clip.imageSrc} fullSrc={clip.fullSrc} alt={clipLabel(clip)} width={clip.width} height={clip.height} />
                                )}
                            </div>}
                            {clip.isVideo && !posted && <ClipParts key={clip.id} clipId={clip.id} title={clipLabel(clip)} image={clip.frame || clip.poster} artists={[...credited, ...others]} />}
                            {!staged && clip.versions.length > 0 && <CompareInvite versions={clip.versions} currentId={clip.id} />}
                        </div>

                        <div className="flex flex-wrap justify-between items-start gap-6">
                            <div className="min-w-0">
                                <h1 className="text-2xl md:text-4xl font-bold tracking-tight text-foreground">{clip.title}</h1>
                                {/* À côté sur un grand écran, bien plus bas sur un petit. */}
                                {people.length > 0 && <p className="mt-1.5 text-base text-muted-foreground lg:hidden">by <People people={people} /></p>}
                                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-3 text-sm text-muted-foreground">
                                    {clip.rating === 'e' && (
                                        <span className="px-2 py-0.5 rounded-full bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs font-bold">
                                            18+
                                        </span>
                                    )}
                                    {!posted && (
                                        <span className="flex items-center gap-1.5 font-medium text-foreground">
                                            <Star className="w-4 h-4 text-amber-400 fill-amber-400" aria-hidden="true" />
                                            {clip.score} points
                                        </span>
                                    )}
                                    <span>{clip.width}×{clip.height}</span>
                                    <span>{clip.ext.toUpperCase()}</span>
                                    <span>{(clip.fileSize / 1e6).toFixed(1)} MB</span>
                                </div>
                            </div>
                            <div className="flex flex-wrap gap-2">
                                {clip.versions.length > 0 && !bothStages(clip.versions) && <CompareButton />}
                                <LikeButton key={clip.id} clipId={clip.id} />
                                <FavoriteButton clip={card} />
                                <ShareButton clipId={clip.id} title={clipLabel(clip)} isVideo={clip.isVideo} />
                                <DownloadButton fileUrl={clip.fileUrl} clipId={clip.id} fileSize={clip.fileSize} ext={clip.ext} />
                                <RemoveClip clipId={clip.id} file={clip.fileUrl} title={clipLabel(clip)} />
                            </div>
                        </div>

                        {clip.note && (
                            <section aria-label="Details">
                                <p className="text-sm text-muted-foreground">From {clip.uploader}</p>
                                <p className="mt-1 whitespace-pre-line break-words leading-relaxed text-foreground">{clip.note}</p>
                            </section>
                        )}

                        {clip.versions.length > 0 && <ClipVersions versions={clip.versions} currentId={clip.id} />}

                        <section aria-label="Tags">
                            <ClipTags tags={clip.tags} added={added} />
                            {!posted && <AddTags key={clip.id} clipId={clip.id} title={clipLabel(clip)} image={clip.frame || clip.poster} has={[...clip.tags.map(tag => tag.name), ...added.map(({ tag }) => tag)]} added={added.map(({ clip: from, tag, kind }) => ({ clip: from, tag, kind }))} series={series.map(tag => tag.name)} season={clipSeason(clip.source)} artists={[...credited, ...others]} isVideo={clip.isVideo} timed={timedUntil(timings)} />}
                        </section>
                    </div>

                    {/* Sur un petit écran, dans l'ordre : le clip, les suggestions, les détails, les commentaires. */}
                    <aside className="order-3 lg:order-none lg:row-span-2 bg-card border border-border rounded-2xl p-6 md:p-7 h-fit lg:sticky lg:top-24">
                        <h2 className="text-lg font-bold text-foreground pb-4 mb-6 border-b border-border">Clip details</h2>
                        <dl className="space-y-6">
                            <Detail icon={User} label={`${people.length > 1 ? 'Animators' : 'Animator'}${clip.presumed ? ' (presumed)' : ''}`}>
                                <dd className="font-semibold text-foreground">
                                    {people.length === 0 && 'Unknown'}
                                    <People people={people} />
                                </dd>
                            </Detail>
                            {(posted || series.length > 0) && (
                                <Detail icon={Clapperboard} label="Series">
                                    <dd className="font-semibold text-foreground">{mainSeries ? <Link href={animeHref(mainSeries.name)} prefetch={false} className="underline decoration-white/30 underline-offset-4 hover:text-white">{clip.title}</Link> : posted ? <Link href={`/animations?${new URLSearchParams({ search: toTag(clip.title) })}`} prefetch={false} className="underline decoration-white/30 underline-offset-4 hover:text-white">{clip.title}</Link> : clip.title}{clip.source && !isLink(clip.source) && <span className="font-normal text-muted-foreground"> {clip.source}</span>}</dd>
                                </Detail>
                            )}
                            <Detail icon={Calendar} label="Added">
                                <dd className="font-semibold text-foreground">{formatDate(clip.createdAt)}</dd>
                                <dd className="text-sm text-muted-foreground truncate">by {clip.uploader}</dd>
                            </Detail>
                        </dl>
                        {/* La source d'origine s'ajoute au lien Sakugabooru, elle ne le remplace pas. */}
                        <div className="flex flex-col gap-3 mt-8 empty:hidden">
                            {[
                                ...(isLink(clip.source) ? [{ href: clip.source, label: 'View original source' }] : []),
                                ...(posted ? [] : [{ href: `https://www.sakugabooru.com/post/show/${clip.id}`, label: 'View on Sakugabooru' }]),
                            ].map(({ href, label }) => (
                                <a
                                    key={label}
                                    href={href}
                                    target="_blank"
                                    rel={posted ? 'noopener noreferrer nofollow ugc' : 'noopener noreferrer'}
                                    className="group btn-smooth flex items-center justify-center gap-2 w-full py-3 rounded-full text-sm font-medium border border-border bg-surface-muted text-foreground hover:border-white/35 hover:bg-white/[0.06]"
                                >
                                    <ExternalLink size={16} className="transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
                                    {label}
                                </a>
                            ))}
                        </div>
                        {posted && (
                            <p className="mt-6 text-sm text-muted-foreground">
                                Posted by a visitor. Something wrong with it? <Link href="/contact" prefetch={false} className="text-foreground underline decoration-white/30 underline-offset-4 hover:decoration-white">Tell me</Link>.
                            </p>
                        )}
                    </aside>

                    <div className="order-4 min-w-0 lg:order-none lg:col-span-2">
                        <Comments key={clip.id} clipId={clip.id} />
                    </div>

                    {(linked.length > 0 || related.length > 0 || choices.length > 1) && (
                        <div className="order-2 min-w-0 space-y-10 py-2 lg:order-none lg:col-span-3 lg:space-y-16 lg:pt-6">
                            {linked.length > 0 && (
                                <section>
                                    <h2 className="text-2xl md:text-3xl font-bold tracking-tight text-foreground mb-5">Goes with this clip</h2>
                                    <ClipGrid clips={linked} strip />
                                </section>
                            )}
                            {(related.length > 0 || choices.length > 1) && <MoreFrom key={clip.id} clipId={clip.id} tags={choices} first={related} />}
                        </div>
                    )}
                </div>
            </div>
        </main>
    );
}
