"use client";

import { Download, Share2, X } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { makeCompareVideo, videoSettings } from "@/lib/compare-video";
import type { FrameReader } from "@/lib/frame-reader";
import type { Piece } from "@/lib/pieces";
import { track } from "@/lib/track";

interface Props {
    finished: FrameReader;
    drawings: FrameReader;
    pieces: Piece[];
    fileName: string;
    /** Arrête les lecteurs avant : la fabrication se sert des mêmes images. */
    onStart: () => void;
    /** Fenêtre fermée : les lecteurs redemandent leurs images. */
    onClose: () => void;
}

type State = { step: 'making'; done: number } | { step: 'ready'; file: File; url: string } | { step: 'failed' } | null;

const solid = "btn-smooth inline-flex items-center justify-center gap-2 h-11 px-6 rounded-full bg-foreground text-background text-sm font-semibold hover:bg-white touch-manipulation";
const outline = "btn-smooth inline-flex items-center justify-center gap-2 h-11 px-5 rounded-full border border-white/15 bg-surface-muted text-sm font-semibold text-foreground hover:border-white/35 touch-manipulation";

const subscribe = () => () => {};
/** Partage d'un fichier par le téléphone ; ailleurs, on l'enregistre. */
const useCanShare = () => useSyncExternalStore(subscribe, () => window.matchMedia('(pointer: coarse)').matches && typeof navigator.canShare === 'function', () => false);

export function CompareVideo({ finished, drawings, pieces, fileName, onStart, onClose }: Props) {
    const [codec, setCodec] = useState('');
    const [state, setState] = useState<State>(null);
    const work = useRef<AbortController | null>(null);
    const url = useRef('');
    const boxRef = useRef<HTMLDialogElement>(null);
    const canShare = useCanShare();

    useEffect(() => {
        let gone = false;
        void videoSettings().then(settings => { if (!gone) setCodec(settings?.codec ?? ''); });
        return () => {
            gone = true;
            work.current?.abort();
            URL.revokeObjectURL(url.current);
        };
    }, []);

    if (!codec) return null;

    const save = (href: string, name: string) => {
        const anchor = document.createElement('a');
        anchor.href = href;
        anchor.download = name;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
    };

    const start = async () => {
        onStart();
        track('download', 'comparison');
        const controller = work.current = new AbortController();
        setState({ step: 'making', done: 0 });
        boxRef.current?.showModal();
        try {
            const blob = await makeCompareVideo({
                finished, drawings, pieces, signal: controller.signal,
                onProgress: done => setState({ step: 'making', done }),
            });
            if (controller.signal.aborted) return;
            url.current = URL.createObjectURL(blob);
            const name = blob.type === 'video/webm' ? fileName.replace(/mp4$/, 'webm') : fileName;
            setState({ step: 'ready', file: new File([blob], name, { type: blob.type }), url: url.current });
            // Comme le bouton Download d'un clip : sur ordinateur, le fichier arrive tout seul.
            // Sur téléphone, on laisse choisir entre partager et enregistrer.
            if (!canShare) save(url.current, name);
        } catch (error) {
            console.error('Comparison video:', error);
            if (!controller.signal.aborted) setState({ step: 'failed' });
        }
    };

    const closed = () => {
        work.current?.abort();
        URL.revokeObjectURL(url.current);
        setState(null);
        onClose();
    };

    const share = (file: File) => {
        void navigator.share({ files: [file] }).catch(() => undefined);
    };

    return (
        <>
            {/* Même allure que le bouton Download d'un clip ; sur téléphone, la flèche seule. */}
            <button type="button" onClick={() => void start()} title="Download both" className="group btn-smooth flex h-10 min-w-10 items-center justify-center gap-2 sm:px-5 rounded-full text-sm font-medium border border-border bg-surface-muted text-foreground hover:border-white/35 hover:bg-white/[0.06]">
                <Download size={18} className="transition-transform duration-200 group-hover:translate-y-0.5" aria-hidden="true" />
                <span className="max-sm:sr-only">Download both</span>
            </button>
            <dialog
                ref={boxRef}
                aria-label="Comparison video"
                // Les fenêtres imbriquées : celle de la comparaison ne doit pas se fermer avec celle-ci.
                onClose={event => { event.stopPropagation(); closed(); }}
                onCancel={event => event.stopPropagation()}
                className="m-auto w-[min(92vw,26rem)] max-h-[92dvh] overflow-y-auto rounded-2xl border border-white/15 bg-card p-5 text-center text-foreground backdrop:bg-black/70"
            >
                <div className="flex items-center justify-between gap-3 mb-4">
                    <p className="font-bold">Comparison video</p>
                    <button type="button" onClick={() => boxRef.current?.close()} aria-label="Close the video" className={`${outline} w-11 !px-0`}>
                        <X size={18} aria-hidden="true" />
                    </button>
                </div>
                {state?.step === 'making' && (
                    <div role="status" className="py-6">
                        <p className="text-sm text-muted-foreground tabular-nums">Making your video… {Math.round(state.done * 100)}%</p>
                        <div className="mt-3 h-1.5 rounded-full bg-surface-muted overflow-hidden">
                            <div className="h-full bg-foreground transition-[width] duration-200" style={{ width: `${state.done * 100}%` }} />
                        </div>
                    </div>
                )}
                {state?.step === 'failed' && <p role="status" className="py-6 text-sm text-muted-foreground">Your browser couldn&apos;t make this video.</p>}
                {state?.step === 'ready' && (
                    <>
                        <video src={state.url} controls autoPlay loop muted playsInline className="mx-auto max-h-[60dvh] rounded-xl bg-black" />
                        {codec === 'vp8' && <p className="mt-3 text-xs text-muted-foreground">This browser makes a WebM video, which X or iPhone may refuse. Chrome or Safari make an MP4.</p>}
                        <div className="mt-4 flex flex-wrap justify-center gap-3">
                            {canShare && navigator.canShare({ files: [state.file] }) && (
                                <button type="button" onClick={() => share(state.file)} className={solid}>
                                    <Share2 size={16} aria-hidden="true" />
                                    Share
                                </button>
                            )}
                            <a href={state.url} download={state.file.name} className={canShare ? outline : solid}>
                                <Download size={16} aria-hidden="true" />
                                Download
                            </a>
                        </div>
                    </>
                )}
            </dialog>
        </>
    );
}
