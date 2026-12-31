"use client";

import { Check, Globe, Lock, Share2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { GoogleButton } from "@/components/google-button";
import { Modal } from "@/components/modal";
import { useShare } from "@/components/share-button";
import { useAccount } from "@/lib/account";

export const quiet = "btn-smooth inline-flex h-10 items-center gap-2 rounded-full border border-border bg-surface-muted px-4 text-sm font-medium text-foreground hover:border-white/35 touch-manipulation disabled:opacity-60";

/** Le même, avec seulement une icône. */
export const quietIcon = "btn-smooth inline-flex h-10 w-10 items-center justify-center rounded-full border border-border bg-surface-muted text-foreground hover:border-white/35 touch-manipulation";

interface VisibilityProps {
    /** « this collection », « your likes ». */
    what: string;
    open: boolean;
    onChange: (open: boolean) => Promise<unknown>;
    /** Adresse à partager quand c'est public. */
    link: (name: string) => string;
    /** Page où revenir après la connexion. */
    here: string;
}

/** Privé ou public, comme on veut, et le lien à envoyer quand c'est public. */
export function Visibility({ what, open, onChange, link, here }: VisibilityProps) {
    const account = useAccount();
    const [asking, setAsking] = useState(false);
    const [problem, setProblem] = useState(false);
    const { copied, share } = useShare('Sakugaa');
    const change = (next: boolean) => {
        setProblem(false);
        onChange(next).catch(() => setProblem(true));
    };
    const name = account?.name;
    return (
        <>
            <button type="button" aria-label={open ? `Public, make ${what} private` : `Private, make ${what} public`} onClick={() => (open ? change(false) : setAsking(true))} className={quiet}>
                {open ? <Globe size={16} aria-hidden="true" /> : <Lock size={16} aria-hidden="true" />}
                {open ? 'Public' : 'Private'}
            </button>
            {open && name && (
                <button type="button" onClick={() => void share(link(name))} className={quiet}>
                    {copied ? <Check size={16} aria-hidden="true" /> : <Share2 size={16} aria-hidden="true" />}
                    <span role="status">{copied ? 'Link copied' : 'Share'}</span>
                </button>
            )}
            {problem && <span role="alert" className="self-center text-sm text-rose-400">That didn&apos;t work, try again in a moment</span>}
            {asking && (name ? (
                <ConfirmDialog calm icon={Globe} title="Make it public?" text={`Anyone will be able to see ${what} on your page, next to your name ${name}. You can go back to private whenever you want.`} action="Make public" onConfirm={() => change(true)} onClose={() => setAsking(false)} />
            ) : (
                <Modal title={account ? 'Pick a name first' : 'Sign in to share it'} onClose={() => setAsking(false)}>
                    <p className="mb-5 text-sm leading-relaxed text-muted-foreground">A public page needs a name on it. Everything stays private until you say so.</p>
                    {account
                        ? <Link href={`/account?next=${encodeURIComponent(here)}`} className="btn-smooth inline-flex h-11 items-center rounded-full bg-foreground px-6 text-sm font-semibold text-background hover:bg-white">Choose a name</Link>
                        : <GoogleButton next={here} />}
                </Modal>
            ))}
        </>
    );
}
