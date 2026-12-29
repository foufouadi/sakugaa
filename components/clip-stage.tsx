"use client";

import { Columns2, Play, Square } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useLayoutEffect, useRef, useState, type ComponentProps, type CSSProperties, type KeyboardEvent } from "react";
import { ClipImage } from "@/components/clip-image";
import { ClipImageViewer } from "@/components/clip-image-viewer";
import { ClipPlayer } from "@/components/clip-player";
import { openCompare, prepareTool } from "@/components/clip-versions";
import { calm, useWipe, WipeLayers } from "@/components/wipe";
import type { ClipVersion } from "@/app/type/sakugabooru";
import { ALL_STAGED } from "@/lib/staged";
import { usePartPanel } from "@/lib/part-panel";
import type { PlayerStart } from "@/lib/player-link";
import { setShownVersion } from "@/lib/shown-version";
import { STEPS, type StepGroup } from "@/lib/stage";

/** Temps passé sur chaque étape quand elles défilent toutes seules. */
const TOUR_MS = 3400;

interface ClipStageProps {
    groups: StepGroup[];
    /** Le clip de la page. */
    current: ClipVersion;
    title: string;
    start: PlayerStart;
    credits: ComponentProps<typeof ClipPlayer>['credits'];
    /** Au milieu d'une autre page : la vidéo n'est chargée qu'à son approche, et s'arrête hors de l'écran. */
    guest?: boolean;
}

const pill = "btn-smooth inline-flex items-center justify-center gap-2 h-9 px-4 shrink-0 whitespace-nowrap rounded-full text-sm font-semibold touch-manipulation";

/** Première image de l'étape, demandée dès que la souris s'en approche. */
const prepare = (version: ClipVersion) => { new Image().src = version.isVideo ? version.frame || version.poster : version.imageSrc; };

/** Un plan, de l'esquisse à l'écran : un seul grand écran, et une étape par onglet pour changer ce qu'il montre. */
export function ClipStage({ groups, current, title, start, credits, guest = false }: ClipStageProps) {
    const id = useId();
    const { boxRef, copyRef, edgeRef, copy, reveal } = useWipe();
    const tabsRef = useRef<HTMLDivElement>(null);

    const [chosen, setChosen] = useState(current);
    const [near, setNear] = useState(!guest);
    const [touring, setTouring] = useState(false);
    /** Étape arrivée à l'écran. */
    const [settled, setSettled] = useState(current.id);
    /** Hauteur du lecteur, gardée pour une image fixe : la page ne bouge pas d'une étape à l'autre. */
    const [height, setHeight] = useState(0);

    // On ne peut noter un passage que sur la vidéo de la page.
    const marking = usePartPanel().clip === current.id;
    const shown = marking ? current : chosen;
    const index = groups.findIndex(({ files }) => files.some(file => file.id === shown.id));
    const files = groups[index]?.files ?? [];
    const step = groups[index]?.step;
    const isCurrent = shown.id === current.id;
    const label = step ? STEPS[step].label : shown.stage ?? '';
    const waiting = settled !== shown.id;
    /** Tous les lecteurs ont les proportions de l'image finie. */
    const screen = groups.at(-1)!.files[0]!;

    const show = (version: ClipVersion) => {
        if (version.id === shown.id) return;
        const next = groups.findIndex(({ files }) => files.includes(version));
        if (shown.isVideo && boxRef.current) setHeight(boxRef.current.offsetHeight);
        // Vers l'image finie, ou vers l'esquisse. Une image fixe prend aussi la place des commandes : la copie la couvre en entier.
        copy(next < index ? -1 : 1, !version.isVideo);
        setChosen(version);
    };
    const pick = (version: ClipVersion) => {
        setTouring(false);
        show(version);
    };

    // Le nouvel écran est déjà là, sous la copie de l'ancien.
    useLayoutEffect(() => reveal(() => setSettled(shown.id)), [shown.id, reveal]);

    // Les étapes l'une après l'autre, jusqu'à l'image finie.
    useEffect(() => {
        if (!touring || waiting) return;
        const timer = setTimeout(() => {
            const next = groups[index + 1]?.files[0];
            if (next) show(next);
            else setTouring(false);
        }, TOUR_MS);
        return () => clearTimeout(timer);
    });

    useEffect(() => {
        setShownVersion(isCurrent ? null : shown);
        return () => setShownVersion(null);
    }, [shown, isCurrent]);

    // Sur téléphone, l'étape choisie reste au milieu de la rangée.
    useEffect(() => {
        const row = tabsRef.current;
        const tab = row?.querySelector<HTMLElement>('[aria-selected=true]');
        if (row && tab) row.scrollTo({ left: tab.offsetLeft - (row.clientWidth - tab.offsetWidth) / 2, behavior: calm() ? 'auto' : 'smooth' });
    }, [index]);

    useEffect(() => {
        let width = window.innerWidth;
        const onResize = () => {
            if (window.innerWidth === width) return;
            width = window.innerWidth;
            setHeight(0);
        };
        window.addEventListener('resize', onResize);
        return () => window.removeEventListener('resize', onResize);
    }, []);

    useEffect(() => {
        const box = boxRef.current;
        if (!guest || !box) return;
        let paused: HTMLVideoElement | null = null;
        const loading = new IntersectionObserver(([entry]) => {
            if (!entry?.isIntersecting) return;
            setNear(true);
            loading.disconnect();
        }, { rootMargin: '500px 0px' });
        const watching = new IntersectionObserver(([entry]) => {
            const video = box.querySelector('video');
            if (!entry?.isIntersecting) {
                setTouring(false);
                paused = video && !video.paused ? video : null;
                paused?.pause();
            } else if (paused && paused === video) {
                void video.play().catch(() => {});
            }
        });
        loading.observe(box);
        watching.observe(box);
        return () => {
            loading.disconnect();
            watching.disconnect();
        };
    }, [boxRef, guest]);

    const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        const to = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: groups.length - 1 }[event.key];
        if (to === undefined) return;
        event.preventDefault();
        // Sinon, le lecteur avancerait aussi d'une image.
        event.stopPropagation();
        const group = groups[to];
        if (!group) return;
        pick(group.files[0]!);
        tabsRef.current?.querySelectorAll<HTMLElement>('[role=tab]')[to]?.focus({ preventScroll: true });
    };

    const tour = () => {
        if (touring) return setTouring(false);
        setTouring(true);
        show(groups[0]!.files[0]!);
    };

    const count = groups.length;
    const done = touring && waiting ? index : index + 1;

    return (
        <section aria-label="How this shot was made">
            <div className="@container overflow-hidden rounded-2xl border border-border bg-card [--screen:clamp(15rem,100dvh-19rem,72vh)]">
                <div ref={tabsRef} className="relative overflow-x-auto [scrollbar-width:none]">
                    <div
                        role="tablist"
                        aria-label="Stages of this shot"
                        onKeyDown={onKeyDown}
                        style={{ '--count': count, '--at': Math.max(0, index) } as CSSProperties}
                        className="relative grid min-w-full w-max grid-cols-[repeat(var(--count),minmax(7.25rem,1fr))] @2xl:w-full @2xl:grid-cols-[repeat(var(--count),minmax(0,1fr))]"
                    >
                        <span aria-hidden="true" className={`stage-mark absolute inset-y-0 left-0 w-[calc(100%/var(--count))] bg-white/[0.07] ${index < 0 ? 'opacity-0' : ''}`} />
                        {groups.map(({ step, files }, i) => {
                            const selected = i === index;
                            const cover = files[0]!;
                            return (
                                <button
                                    key={step}
                                    type="button"
                                    role="tab"
                                    id={`${id}-${step}`}
                                    aria-selected={selected}
                                    aria-controls={`${id}-screen`}
                                    tabIndex={selected || (index < 0 && i === 0) ? 0 : -1}
                                    onClick={() => pick(cover)}
                                    onPointerEnter={() => prepare(cover)}
                                    className="group relative flex min-w-0 flex-col gap-2 p-2.5 pb-3 text-left -outline-offset-2! touch-manipulation @2xl:flex-row @2xl:items-center @2xl:gap-2.5"
                                >
                                    <span aria-hidden="true" className={`relative block aspect-video w-full shrink-0 overflow-hidden rounded-lg bg-black transition-opacity duration-300 @2xl:w-16 ${selected ? '' : 'opacity-55 group-hover:opacity-100'} ${selected && waiting ? 'animate-pulse [animation-delay:250ms]' : ''}`}>
                                        <span className={`absolute inset-0 ${cover.explicit && !current.explicit ? 'blur-md scale-110' : ''}`}>
                                            <ClipImage frame={cover.frame} poster={cover.poster} alt="" />
                                        </span>
                                    </span>
                                    <span className={`min-w-0 text-[13px] font-semibold leading-tight transition-colors duration-300 ${selected ? 'text-foreground' : 'text-muted-foreground group-hover:text-foreground'}`}>{STEPS[step].label}</span>
                                </button>
                            );
                        })}
                        {/* Le chemin déjà fait, de l'esquisse à l'étape à l'écran. */}
                        <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-0.5 bg-white/10">
                            <span
                                className="block h-full origin-left bg-foreground motion-reduce:transition-none!"
                                style={{ transform: `scaleX(${done / count})`, transition: touring && !waiting ? `transform ${TOUR_MS}ms linear` : 'transform 500ms cubic-bezier(0.22, 1, 0.36, 1)' }}
                            />
                        </span>
                    </div>
                </div>

                <div className="flex flex-col gap-3 px-3.5 py-3 @2xl:flex-row @2xl:items-center @2xl:gap-4">
                    <p key={step ?? 'none'} className="rise min-h-10 flex-1 text-sm leading-5 text-muted-foreground @2xl:flex @2xl:items-center">{step ? STEPS[step].text : label}</p>
                    <div className="flex items-center gap-2">
                        {files.length > 1 && (
                            <div role="group" aria-label={`${label} files`} className="flex max-w-36 overflow-x-auto rounded-full bg-surface-muted p-0.5 [scrollbar-width:none]">
                                {files.map((file, i) => (
                                    <button key={file.id} type="button" aria-pressed={file.id === shown.id} aria-label={`${label}, ${i + 1} of ${files.length}`} onClick={() => pick(file)} onPointerEnter={() => prepare(file)} className={`h-8 min-w-8 shrink-0 rounded-full text-xs font-semibold tabular-nums touch-manipulation transition-colors duration-200 ${file.id === shown.id ? 'bg-white/15 text-foreground' : 'text-muted-foreground hover:text-foreground'}`}>{i + 1}</button>
                                ))}
                            </div>
                        )}
                        <button type="button" data-count={touring ? undefined : 'play'} onClick={tour} className={`${pill} flex-1 border border-border bg-surface-muted text-foreground hover:border-white/35 @2xl:flex-none`}>
                            {touring ? <Square size={13} className="fill-current" aria-hidden="true" /> : <Play size={14} className="fill-current" aria-hidden="true" />}
                            <span>{touring ? 'Stop' : 'Play all'}</span>
                        </button>
                        <button type="button" data-count="compare" onClick={() => { setTouring(false); openCompare(shown.id); }} onPointerEnter={prepareTool} onFocus={prepareTool} className={`${pill} bg-foreground text-background hover:bg-white`}>
                            <Columns2 size={16} aria-hidden="true" /> <span>Compare</span>
                        </button>
                    </div>
                </div>

                <div ref={boxRef} id={`${id}-screen`} role="tabpanel" aria-label={label || title} className="relative overflow-hidden bg-black">
                    {!near ? (
                        // La place du lecteur et de ses commandes.
                        <div className="pb-[9.0625rem] @2xl:pb-[6.5rem]">
                            <div className="relative aspect-video max-h-(--screen) w-full"><ClipImage frame={shown.frame} poster={shown.poster} alt="" /></div>
                        </div>
                    ) : shown.isVideo ? (
                        <ClipPlayer
                            key={shown.id}
                            guest={guest}
                            clipId={shown.id}
                            src={shown.videoSrc}
                            poster={shown.frame || shown.poster}
                            width={screen.width}
                            height={screen.height}
                            title={isCurrent ? title : `${title}, ${label}`}
                            {...(isCurrent && { primary: !guest, start, credits })}
                        />
                    ) : (
                        <div style={height ? { height } : undefined} className={height ? '' : 'aspect-video w-full max-h-(--screen)'}>
                            <ClipImageViewer key={shown.id} fill src={shown.imageSrc} fullSrc={shown.fullSrc} alt={`${title}, ${label}`} width={shown.width} height={shown.height} />
                        </div>
                    )}
                    <WipeLayers copyRef={copyRef} edgeRef={edgeRef} />
                </div>
            </div>
            <p className="mt-3 text-sm text-muted-foreground">
                It&apos;s all from the same shot, but not always from the same moment.{' '}
                {!guest && <Link href={ALL_STAGED} prefetch={false} className="whitespace-nowrap text-foreground underline decoration-white/30 underline-offset-4 hover:decoration-white">More shots like this</Link>}
            </p>
        </section>
    );
}
