"use client";

import { ArrowRight, Columns2, X } from "lucide-react";
import Link from "next/link";
import { useState, type CSSProperties } from "react";
import { ClipImage } from "@/components/clip-image";
import { ClipImageViewer } from "@/components/clip-image-viewer";
import { ClipPlayer } from "@/components/clip-player";
import { caption, Thumbnail, thumbnailClass } from "@/components/clip-thumbnail";
import { PendingLabel } from "@/components/link-pending";
import type { ClipVersion } from "@/app/type/sakugabooru";
import { MIN_STEPS, STEP_ORDER, STEPS, type Step } from "@/lib/stage";

/** Les étapes d'un plan, dans l'ordre, avec leurs fichiers. Vide s'il n'y en a pas assez. */
export function groupSteps(versions: ClipVersion[]): { step: Step; files: ClipVersion[] }[] {
    // Une vidéo en dit plus qu'une page de carnet : elle passe devant.
    const moving = (version: ClipVersion) => Number(Boolean(version.movingSrc));
    const groups = STEP_ORDER.map(step => ({ step, files: versions.filter(version => version.step === step).sort((a, b) => moving(b) - moving(a)) })).filter(({ files }) => files.length > 0);
    return groups.length >= MIN_STEPS ? groups : [];
}

interface ClipStepsProps {
    groups: { step: Step; files: ClipVersion[] }[];
    currentId: number;
    /** Ouvre la comparaison sur ce fichier. */
    onCompare: (id: number) => void;
    /** L'outil de comparaison sera sans doute demandé. */
    onNearCompare: () => void;
}

const action = "btn-smooth inline-flex items-center gap-2 h-10 px-4 rounded-full border border-border bg-surface-muted text-sm font-semibold text-foreground hover:border-white/35";

/** Comment ce plan a été fait : une carte par métier, et l'étape choisie en grand. */
export function ClipSteps({ groups, currentId, onCompare, onNearCompare }: ClipStepsProps) {
    const [open, setOpen] = useState<{ step: Step; id: number } | null>(null);
    const watched = groups.flatMap(({ files }) => files).find(({ id }) => id === currentId);
    // Sur une seule ligne s'il y a la place, sinon de haut en bas.
    const [row, card, image, panel] = groups.length > 4
        ? ['@3xl:grid-cols-[repeat(var(--steps),minmax(0,1fr))]', '@3xl:flex-col @3xl:items-stretch @3xl:gap-3', '@3xl:w-full', '@3xl:row-start-2 @3xl:col-span-full']
        : ['@2xl:grid-cols-[repeat(var(--steps),minmax(0,1fr))]', '@2xl:flex-col @2xl:items-stretch @2xl:gap-3', '@2xl:w-full', '@2xl:row-start-2 @2xl:col-span-full'];

    return (
        <div className="@container">
            <ol style={{ '--steps': groups.length } as CSSProperties} className={`grid gap-2 @2xl:gap-3 ${row}`}>
                {groups.map(({ step, files }, index) => {
                    const cover = files.find(({ id }) => id === currentId) ?? files[0]!;
                    const selected = open?.step === step ? files.find(({ id }) => id === open.id) : undefined;
                    return (
                        <li key={step} className="contents">
                            <button
                                type="button"
                                aria-expanded={Boolean(selected)}
                                aria-controls={selected ? 'step-panel' : undefined}
                                onClick={() => setOpen(selected ? null : { step, id: cover.id })}
                                className={`group flex items-start gap-4 rounded-2xl border p-2.5 text-left transition-colors duration-200 ${card} ${selected ? 'border-white/60 bg-white/[0.06]' : 'border-border bg-card hover:border-white/35'}`}
                            >
                                <span aria-hidden="true" className={`relative block aspect-video w-32 sm:w-44 shrink-0 overflow-hidden rounded-xl bg-black ${image}`}>
                                    <span className={`absolute inset-0 ${cover.explicit && !watched?.explicit ? 'blur-xl scale-110' : ''}`}>
                                        <ClipImage frame={cover.frame} poster={cover.poster} alt="" />
                                    </span>
                                    {files.length > 1 && <span className="absolute bottom-1.5 right-1.5 rounded-full bg-black/70 px-2 py-0.5 text-[11px] font-bold tabular-nums text-white">{files.length}</span>}
                                </span>
                                <span className="min-w-0 py-0.5">
                                    <span className="block text-sm font-bold text-foreground">
                                        <span className="mr-1.5 font-normal tabular-nums text-muted-foreground">{index + 1}</span>
                                        {STEPS[step].label}
                                    </span>
                                    <span className="mt-1 block text-sm leading-snug text-muted-foreground">{STEPS[step].text}</span>
                                </span>
                            </button>
                            {selected && (
                                <div id="step-panel" className={`mb-3 min-w-0 ${panel}`}>
                                    <div className="relative overflow-hidden rounded-2xl border border-border bg-black">
                                        {selected.isVideo ? (
                                            <ClipPlayer key={selected.id} clipId={selected.id} src={selected.videoSrc} poster={selected.frame || selected.poster} width={selected.width} height={selected.height} title={`${selected.title}, ${STEPS[step].label}`} />
                                        ) : (
                                            <ClipImageViewer key={selected.id} src={selected.imageSrc} fullSrc={selected.fullSrc} alt={`${selected.title}, ${STEPS[step].label}`} width={selected.width} height={selected.height} />
                                        )}
                                    </div>
                                    {files.length > 1 && (
                                        <ul aria-label={STEPS[step].label} className="mt-3 flex gap-2 overflow-x-auto pb-2 [scrollbar-width:thin]">
                                            {files.map((file, i) => (
                                                <li key={file.id} className="shrink-0 w-32">
                                                    <button type="button" aria-pressed={file.id === selected.id} aria-label={`${caption(file)}, ${i + 1} of ${files.length}`} onClick={() => setOpen({ step, id: file.id })} className={`w-full ${thumbnailClass(file.id === selected.id)}`}>
                                                        <Thumbnail version={file} current={file.id === selected.id || Boolean(watched?.explicit)} />
                                                    </button>
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                    <div className="mt-3 flex flex-wrap gap-2">
                                        {step !== 'finished' && (
                                            <button type="button" onClick={() => onCompare(selected.id)} onPointerEnter={onNearCompare} onFocus={onNearCompare} className={action}>
                                                <Columns2 size={16} aria-hidden="true" /> Compare with the finished shot
                                            </button>
                                        )}
                                        {selected.id !== currentId && (
                                            <Link href={`/clips/${selected.id}`} prefetch={false} className={action}>
                                                <PendingLabel>Open its page <ArrowRight size={16} aria-hidden="true" /></PendingLabel>
                                            </Link>
                                        )}
                                        <button type="button" onClick={() => setOpen(null)} className={action}>
                                            <X size={16} aria-hidden="true" /> Close
                                        </button>
                                    </div>
                                </div>
                            )}
                        </li>
                    );
                })}
            </ol>
            <p className="mt-4 text-sm text-muted-foreground">
                It&apos;s all from the same shot, but not always from the same moment.{' '}
                <Link href="/making-of" prefetch={false} className="whitespace-nowrap text-foreground underline decoration-white/30 underline-offset-4 hover:decoration-white">More shots like this</Link>
            </p>
        </div>
    );
}
