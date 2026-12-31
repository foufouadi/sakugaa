"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";

/** Une petite fenêtre : en bas de l'écran sur un téléphone, au milieu ailleurs. À afficher seulement quand elle est demandée. */
export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
    const ref = useRef<HTMLDialogElement>(null);
    const id = useId();
    useEffect(() => {
        const dialog = ref.current;
        dialog?.showModal();
        return () => dialog?.close();
    }, []);
    return (
        <dialog
            ref={ref}
            aria-labelledby={id}
            onCancel={event => { event.preventDefault(); onClose(); }}
            onClick={event => { if (event.target === event.currentTarget) onClose(); }}
            className="m-auto w-[calc(100%-2.5rem)] max-w-md rounded-3xl border border-white/15 bg-card p-0 text-foreground shadow-[0_24px_80px_rgba(0,0,0,0.7)] backdrop:bg-black/70 max-sm:mb-0 max-sm:w-full max-sm:max-w-none max-sm:rounded-b-none max-sm:border-x-0 max-sm:border-b-0"
        >
            <div className="rise p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
                <div className="mb-5 flex items-center justify-between gap-4">
                    <h2 id={id} className="text-xl font-bold tracking-tight">{title}</h2>
                    <button type="button" onClick={onClose} aria-label="Close" className="btn-smooth -mr-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-white/10 hover:text-foreground"><X size={20} aria-hidden="true" /></button>
                </div>
                {children}
            </div>
        </dialog>
    );
}
