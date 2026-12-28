"use client";

import { EyeOff, ShieldCheck, Undo2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { api, errorCode, signInUrl, useAccount } from "@/lib/account";
import { isPostId } from "@/lib/posts";

const button = "btn-smooth flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-medium border border-border bg-surface-muted text-foreground hover:border-white/35 hover:bg-white/[0.06]";

/** Retire le clip du site, ou le remet. Pour l'administrateur seul : le serveur vérifie à chaque appel que c'est bien lui. */
export function RemoveClip({ clipId, file, title }: { clipId: number; file: string; title: string }) {
    const admin = useAccount()?.admin;
    const [removed, setRemoved] = useState(false);
    const [asking, setAsking] = useState(false);
    const [problem, setProblem] = useState('');
    if (!admin) return null;
    // Le clip d'un visiteur se corrige et se retire à côté des autres, avec une raison pour son auteur.
    if (isPostId(clipId)) return <Link href="/admin#clips" prefetch={false} className={button}><ShieldCheck size={18} aria-hidden="true" /> Moderate</Link>;

    const change = async (remove: boolean) => {
        setProblem('');
        try {
            await api(`admin/removed/${clipId}`, remove ? 'PUT' : 'DELETE', remove ? { file, title } : undefined);
            setRemoved(remove);
        } catch (error) {
            setProblem(errorCode(error));
        }
    };

    return (
        <>
            <button
                type="button"
                onClick={() => removed ? void change(false) : setAsking(true)}
                className={button}
            >
                {removed ? <Undo2 size={18} aria-hidden="true" /> : <EyeOff size={18} aria-hidden="true" />}
                {removed ? 'Put back' : 'Remove'}
            </button>
            {removed && !problem && <p role="status" className="basis-full text-sm text-muted-foreground">Removed. It will be gone everywhere on the site within two minutes.</p>}
            {problem && (
                <p role="alert" className="basis-full text-sm text-rose-400">
                    {problem === 'recent' ? <>Please <a href={signInUrl(`/clips/${clipId}`)} className="underline underline-offset-4">sign in again</a> first.</> : 'This did not work. Please try again.'}
                </p>
            )}
            {asking && (
                <ConfirmDialog title="Remove this clip?" icon={EyeOff} text="It will disappear from the whole site: its page, the lists, the search and favorites. You can put it back later, here or from the Clips tab of your statistics." action="Remove" onConfirm={() => void change(true)} onClose={() => setAsking(false)} />
            )}
        </>
    );
}
