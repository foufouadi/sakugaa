"use client";

import { Columns2, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ClipImage } from "@/components/clip-image";
import { Thumbnail, thumbnailClass } from "@/components/clip-thumbnail";
import { LinkPending } from "@/components/link-pending";
import type { ClipVersion } from "@/app/type/sakugabooru";
import { knownPieces } from "@/lib/known-matches";
import { bothStages, groupSteps } from "@/lib/stage";
import { track } from "@/lib/track";

/** Milieu de la première image d'un passage, à 24 images par seconde. */
const HALF_FRAME = 1001 / 48000;

const pill = "btn-smooth inline-flex items-center justify-center gap-2 h-10 shrink-0 rounded-full border border-border bg-surface-muted text-sm font-semibold text-foreground hover:border-white/35";

function Group({ title, versions, currentId, className = '' }: { title: string; versions: ClipVersion[]; currentId: number; className?: string }) {
    return (
        <div className={`min-w-0 ${className}`}>
            <h3 className="text-sm text-muted-foreground mb-3">
                {title}{versions.length > 1 && <span className="tabular-nums"> ({versions.length})</span>}
            </h3>
            <ul className="flex gap-3 overflow-x-auto pb-2 [scrollbar-width:thin]">
                {versions.map(version => {
                    const current = version.id === currentId;
                    return (
                        <li key={version.id} className="shrink-0 w-44 sm:w-52">
                            <Link href={`/clips/${version.id}`} prefetch={false} aria-current={current ? 'page' : undefined} className={thumbnailClass(current)}>
                                <Thumbnail version={version} current={current} />
                                {current && <span className="absolute top-2 left-2 rounded-full bg-foreground text-background px-2 py-0.5 text-[11px] font-bold">Watching</span>}
                                <LinkPending />
                            </Link>
                        </li>
                    );
                })}
            </ul>
        </div>
    );
}

/** Tout l'outil de comparaison : un quart du code de la page, chargé seulement pour qui s'en sert. */
const loadTool = () => import('@/components/clip-compare').then(module => module.ClipCompare);
type Tool = Awaited<ReturnType<typeof loadTool>>;
/** Dès que la souris ou le doigt touche un bouton : la fenêtre s'ouvre alors sans attendre. */
export const prepareTool = () => void loadTool().catch(() => {});

const OPEN_COMPARE = 'sakugaa:compare';
/** La fenêtre elle-même appartient à ClipVersions. */
export const openCompare = (id = 0) => window.dispatchEvent(new CustomEvent(OPEN_COMPARE, { detail: id }));
const opener = { type: 'button', onClick: () => openCompare(), onPointerEnter: prepareTool, onFocus: prepareTool } as const;

const pickFrom = (side: ClipVersion[], ...ids: number[]) => ids.map(id => side.find(version => version.id === id)).find(Boolean) ?? side[0];

/** Rien que des dessins en couleur, ou de tout. */
const drawingsTitle = (drawings: ClipVersion[]) => (drawings.every(({ stage }) => stage === 'Color') ? 'Color' : 'Drawings');

/** Image d'un calage déjà connu : les deux moitiés montrent alors le même instant. */
const frameAt = (version: ClipVersion, time?: number) => version.frame && time !== undefined ? `${version.frame}?t=${time.toFixed(3)}` : version.frame;

/** Sous la vidéo : une image coupée en deux, animation et dessin, qui ouvre la comparaison. */
export function CompareInvite({ versions, currentId }: { versions: ClipVersion[]; currentId: number }) {
    const stages = bothStages(versions);
    const finished = stages && pickFrom(stages.finished, currentId);
    const drawing = stages && pickFrom(stages.drawings, currentId);
    if (!finished || !drawing) return null;
    const piece = knownPieces(finished.movingSrc, drawing.movingSrc)?.[0];
    const start = piece && piece.from + HALF_FRAME;
    // Qui regarde déjà un clip explicite n'a pas besoin d'un flou juste en dessous.
    const watched = versions.find(version => version.id === currentId);
    const blur = !watched?.explicit && (finished.explicit || drawing.explicit) ? 'blur-xl scale-110' : '';
    const painted = drawingsTitle(stages.drawings) === 'Color';
    return (
        <button {...opener} className="group btn-smooth flex w-full items-center gap-4 sm:gap-6 rounded-2xl border border-border bg-card p-2.5 sm:p-3 text-left hover:border-white/35">
            <span aria-hidden="true" className="relative block aspect-video w-36 sm:w-60 shrink-0 overflow-hidden rounded-xl bg-black">
                <span className={`absolute inset-0 ${blur}`}>
                    <ClipImage frame={frameAt(finished, start)} poster={finished.poster} alt="" />
                </span>
                <span className="absolute inset-0 [clip-path:inset(0_0_0_50%)]">
                    <span className={`absolute inset-0 bg-black ${blur}`}>
                        <ClipImage frame={frameAt(drawing, piece && start! + piece.offset)} poster={drawing.poster} alt="" />
                    </span>
                </span>
                <span className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-white" />
            </span>
            <span className="min-w-0 flex-1">
                <span className="block text-base sm:text-lg font-bold text-foreground">{painted ? 'See this clip before the final touches' : 'See the drawings behind this clip'}</span>
                <span className="mt-1 hidden sm:block text-sm text-muted-foreground">{painted ? 'Watch the painted drawings and the finished animation side by side, frame by frame.' : 'Watch the animation and its drawings side by side, frame by frame.'}</span>
                <span className="mt-1.5 inline-flex items-center gap-2 text-sm font-semibold text-foreground sm:hidden">
                    <Columns2 size={16} aria-hidden="true" /> Compare
                </span>
            </span>
            <span className="mr-3 hidden sm:inline-flex shrink-0 items-center gap-2 rounded-full bg-foreground px-5 py-2.5 text-sm font-semibold text-background transition-colors duration-200 group-hover:bg-white">
                <Columns2 size={18} aria-hidden="true" /> Compare
            </span>
        </button>
    );
}

/** À côté de Download, quand il n'y a pas de dessins à montrer. */
export function CompareButton() {
    return (
        <button {...opener} className="btn-smooth flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold bg-foreground text-background hover:bg-white">
            <Columns2 size={18} aria-hidden="true" />
            Compare
        </button>
    );
}

/** La vidéo de la page ne prend plus la connexion pendant la comparaison ; renvoie de quoi la remettre. */
function stopLoading(video: HTMLVideoElement): (() => void) | null {
    const { src, currentTime, networkState } = video;
    if (networkState !== HTMLMediaElement.NETWORK_LOADING || !src) return null;
    video.removeAttribute('src');
    video.load();
    return () => {
        video.addEventListener('loadedmetadata', () => {
            video.pause();
            video.currentTime = currentTime;
        }, { once: true });
        video.src = src;
    };
}

/**
 * Les versions d'un même plan : l'animation terminée et les dessins qui ont servi
 * à la faire, avec une vue côte à côte pour les étudier ensemble.
 */
export function ClipVersions({ versions, currentId, hidden = false }: { versions: ClipVersion[]; currentId: number; /** Seulement la fenêtre de comparaison. */ hidden?: boolean }) {
    const dialogRef = useRef<HTMLDialogElement>(null);
    const [comparing, setComparing] = useState(false);
    const [Tool, setTool] = useState<Tool | null>(null);
    const [failed, setFailed] = useState(false);
    /** Version demandée : par le lien (« &with= »), depuis /admin, ou par une étape. */
    const [wanted, setWanted] = useState(0);
    /** Place des réglages de l'outil, entre le titre et la croix. */
    const [bar, setBar] = useState<HTMLElement | null>(null);
    const resume = useRef<(() => void)[]>([]);

    useEffect(() => {
        const open = (from: 'clip' | 'link', id = 0) => {
            document.querySelectorAll('video').forEach(video => {
                video.pause();
                const release = stopLoading(video);
                if (release) resume.current.push(release);
            });
            setWanted(id || Number(new URLSearchParams(window.location.search).get('with')));
            setComparing(true);
            dialogRef.current?.showModal();
            track('compare', from);
            loadTool().then(tool => setTool(() => tool), () => {
                // Le site a sans doute été mis à jour depuis l'ouverture de cette page : la nouvelle a le bon fichier.
                if (from === 'link') return setFailed(true);
                const address = new URL(window.location.href);
                address.searchParams.set('compare', '1');
                window.location.replace(address);
            });
        };
        const onButton = (event: Event) => open('clip', (event as CustomEvent<number>).detail);
        window.addEventListener(OPEN_COMPARE, onButton);
        if (!hidden) track('comparable');
        // Lien direct vers la comparaison, depuis l'accueil.
        const request = new URLSearchParams(window.location.search).has('compare') ? requestAnimationFrame(() => open('link')) : 0;
        return () => {
            cancelAnimationFrame(request);
            window.removeEventListener(OPEN_COMPARE, onButton);
        };
    }, [hidden]);

    const current = versions.find(version => version.id === currentId);
    if (!current) return null;

    const mixed = bothStages(versions);
    const left = mixed ? mixed.finished : [current];
    const right = mixed ? mixed.drawings : versions.filter(version => version.id !== currentId);
    const pick = (side: ClipVersion[]) => pickFrom(side, wanted, currentId) ?? current;
    const steps = groupSteps(versions);
    /** Fiches de personnages et dessins sans étiquette précise : à voir, mais sans métier à nommer. */
    const others = steps.length && !hidden ? versions.filter(version => !version.step) : [];

    return (
        // Sans rien à lister, il ne reste que la fenêtre de comparaison : elle ne prend pas de place, mais doit pouvoir s'ouvrir.
        <section aria-labelledby={steps.length && !others.length ? undefined : 'versions-title'} className={steps.length && !others.length ? 'absolute' : undefined}>
            {(!steps.length || others.length > 0) && (
                <h2 id="versions-title" className="mb-4 text-lg font-bold text-foreground">
                    {steps.length ? 'Also from this shot' : mixed ? 'From drawings to screen' : 'Other versions'}
                </h2>
            )}

            {steps.length > 0 ? (
                others.length > 0 && <Group title="Design sheets and other files" versions={others} currentId={currentId} />
            ) : mixed ? (
                <div className="flex flex-col sm:flex-row gap-5 sm:gap-6">
                    <Group title="Finished animation" versions={mixed.finished} currentId={currentId} className="sm:shrink-0 sm:max-w-[50%]" />
                    <div aria-hidden="true" className="hidden sm:block w-px shrink-0 bg-border" />
                    <Group title={drawingsTitle(mixed.drawings)} versions={mixed.drawings} currentId={currentId} className="sm:flex-1" />
                </div>
            ) : (
                <Group title={current.stage ? drawingsTitle(versions) : 'Finished animation'} versions={versions} currentId={currentId} />
            )}

            <dialog
                ref={dialogRef}
                aria-label="Compare versions"
                onClose={() => {
                    setComparing(false);
                    resume.current.splice(0).forEach(run => run());
                }}
                className="fixed inset-0 m-0 w-full h-full max-w-none max-h-none overflow-y-auto bg-black/75 backdrop-blur-md text-foreground p-3 lg:p-8"
            >
                {comparing && (
                    <div className="compare-body max-w-[2100px] min-h-full mx-auto flex flex-col">
                        {/* Sur téléphone, le nom de l'anime laisse sa place aux vidéos. */}
                        <div className="compare-title flex items-start gap-2 lg:gap-4 mb-2 lg:mb-6">
                            <p className="flex-1 min-w-32 text-xl leading-10 font-bold truncate max-lg:sr-only">{current.title}</p>
                            <div ref={setBar} className="contents" />
                            <div className="flex lg:flex-1 justify-end max-lg:ml-auto">
                                <button type="button" onClick={() => dialogRef.current?.close()} aria-label="Close" className={`${pill} w-10`}>
                                    <X size={18} aria-hidden="true" />
                                </button>
                            </div>
                        </div>
                        {Tool ? (
                            <Tool
                                title={current.title}
                                bar={bar}
                                left={{ title: mixed ? 'Finished animation' : 'This clip', versions: left, initial: pick(left) }}
                                right={{ title: mixed ? drawingsTitle(mixed.drawings) : 'Other version', versions: right, initial: pick(right) }}
                            />
                        ) : (
                            <p role="status" className="m-auto text-sm text-muted-foreground">
                                {failed ? 'The comparison could not be loaded. Please reload the page.' : 'Loading…'}
                            </p>
                        )}
                    </div>
                )}
            </dialog>
        </section>
    );
}
