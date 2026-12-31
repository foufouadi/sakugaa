"use client";

import { Camera } from "lucide-react";
import { useEffect, useState, type Ref } from "react";
import { closeFrames, saveFrame, SaveError, type SaveProblem } from "@/lib/save-frame";
import { track } from "@/lib/track";

const PROBLEMS: Record<SaveProblem, string> = {
    busy: 'Too many downloads, try again in a minute',
    heavy: 'This clip is too big for that',
    failed: 'That didn\'t work, try again',
};

interface SaveFrameProps {
    ref: Ref<HTMLButtonElement>;
    className: string;
    clipId: number;
    src: string;
    /** Arrête la lecture, et donne l'image à l'écran : son milieu en secondes, et son numéro. */
    hold: () => { time: number; frame: number };
}

/** Enregistre l'image à l'écran dans un fichier. */
export function SaveFrame({ ref, className, clipId, src, hold }: SaveFrameProps) {
    const [saving, setSaving] = useState(false);
    const [problem, setProblem] = useState<SaveProblem | null>(null);

    useEffect(() => closeFrames, [src]);
    useEffect(() => {
        if (!problem) return;
        const timer = setTimeout(() => setProblem(null), 3500);
        return () => clearTimeout(timer);
    }, [problem]);

    const save = async () => {
        if (saving) return;
        setProblem(null);
        setSaving(true);
        try {
            await saveFrame({ src, clipId, ...hold() });
            track('download', 'frame');
        } catch (error) {
            setProblem(error instanceof SaveError ? error.problem : 'failed');
        } finally {
            setSaving(false);
        }
    };

    return (
        <button ref={ref} type="button" className={`${className} relative`} onClick={() => void save()} aria-busy={saving} aria-label="Save this frame" title="Save this frame as an image (s)">
            {saving ? <span className="h-[18px] w-[18px] animate-spin rounded-full border-2 border-current/40 border-t-current" aria-hidden="true" /> : <Camera size={19} aria-hidden="true" />}
            <span role="status" className={problem ? 'absolute bottom-full right-0 z-10 mb-2 whitespace-nowrap rounded-full bg-foreground px-3 py-1.5 text-xs font-semibold text-background' : 'sr-only'}>
                {problem ? PROBLEMS[problem] : saving && 'Saving'}
            </span>
        </button>
    );
}
