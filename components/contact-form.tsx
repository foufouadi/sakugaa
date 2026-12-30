"use client";

import { useState, type SubmitEvent } from "react";
import { CONTACT_LIMITS } from "@/lib/contact";

type Status = 'idle' | 'sending' | 'sent' | 'limited' | 'error';

// Le cadre blanchit dans le champ choisi : pas de second contour autour.
const field = "block w-full rounded-2xl border border-border bg-card px-5 text-foreground outline-none! placeholder:text-muted-foreground focus:border-white/40";

/** Un message, et une adresse seulement pour ceux qui veulent une réponse. */
export function ContactForm() {
    const [status, setStatus] = useState<Status>('idle');

    async function submit(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        const data = Object.fromEntries(new FormData(event.currentTarget));
        setStatus('sending');
        try {
            const res = await fetch('/api/contact', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data),
            });
            setStatus(res.ok ? 'sent' : res.status === 429 ? 'limited' : 'error');
        } catch {
            setStatus('error');
        }
    }

    if (status === 'sent') return <p role="status" className="text-2xl font-bold tracking-tight">Got it, thanks!</p>;

    return (
        <form onSubmit={submit}>
            <textarea name="message" required rows={8} maxLength={CONTACT_LIMITS.message} aria-label="Your message" placeholder="Tell me what you think" className={`${field} min-h-56 resize-y py-4 text-lg leading-relaxed`} />
            {/* Piège à robots : invisible pour les visiteurs, doit rester vide. */}
            <div hidden>
                <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" />
            </div>
            <div className="mt-3 flex flex-col gap-3 sm:flex-row">
                <input name="email" type="email" maxLength={CONTACT_LIMITS.email} autoComplete="email" aria-label="Your email, if you want a reply" placeholder="Your email, if you want a reply" className={`${field} h-14 min-w-0 shrink-0 text-base sm:flex-1`} />
                <button type="submit" disabled={status === 'sending'} className="btn-smooth h-14 shrink-0 rounded-2xl bg-foreground px-9 font-semibold text-background hover:bg-white disabled:opacity-60">{status === 'sending' ? 'Sending…' : 'Send'}</button>
            </div>
            <p role="alert" className="mt-3 text-sm text-rose-400 empty:hidden">
                {status === 'limited' ? "That's a lot of messages in a short time, try again later" : status === 'error' ? "Your message didn't go through, try again in a bit" : null}
            </p>
        </form>
    );
}
