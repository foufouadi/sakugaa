"use client";

import Link from "next/link";
import { useId, useState, type SubmitEvent } from "react";
import { CONTACT_LIMITS, CONTACT_TOPICS, type ContactTopic } from "@/lib/contact";

type Status = 'idle' | 'sending' | 'sent' | 'limited' | 'error';

const TOPICS = Object.keys(CONTACT_TOPICS) as ContactTopic[];
const panel = "rounded-3xl border border-border bg-card";
const focus = "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-white";

/** Un message, et rien d'autre à remplir. L'adresse n'est demandée qu'à ceux qui veulent une réponse. */
export function ContactForm() {
    const id = useId();
    const [status, setStatus] = useState<Status>('idle');
    const [topic, setTopic] = useState<ContactTopic>('opinion');
    const [wantsReply, setWantsReply] = useState(false);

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

    if (status === 'sent') {
        return (
            <div role="status" className={`${panel} flex min-h-80 flex-col items-start justify-center p-8 sm:p-10`}>
                <p className="text-3xl font-bold tracking-tight">Got it, thanks!</p>
                <p className="mt-3 text-muted-foreground">{wantsReply ? "I'll answer you by email" : "I'll read it soon"}</p>
                <button type="button" onClick={() => { setStatus('idle'); setWantsReply(false); }} className="btn-smooth mt-8 h-11 rounded-full border border-border bg-surface-muted px-6 text-sm font-semibold hover:border-white/35">
                    Write something else
                </button>
            </div>
        );
    }

    return (
        <form onSubmit={submit} className={`${panel} overflow-hidden transition-colors focus-within:border-white/25`}>
            <fieldset className="flex flex-wrap gap-2 p-5 pb-0 sm:p-6 sm:pb-0">
                <legend className="sr-only">What is it about?</legend>
                {TOPICS.map(key => (
                    <label key={key} className={`btn-smooth relative inline-flex min-h-10 cursor-pointer items-center rounded-full border px-4 text-sm font-medium ${focus} ${topic === key ? 'border-white bg-white text-black' : 'border-border text-muted-foreground hover:border-white/35 hover:text-foreground'}`}>
                        <input type="radio" name="topic" value={key} checked={topic === key} onChange={() => setTopic(key)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
                        {CONTACT_TOPICS[key].label}
                    </label>
                ))}
            </fieldset>

            <label htmlFor={`${id}-message`} className="sr-only">Your message</label>
            <textarea
                id={`${id}-message`}
                name="message"
                required
                rows={6}
                maxLength={CONTACT_LIMITS.message}
                placeholder={CONTACT_TOPICS[topic].hint}
                className="block min-h-44 w-full resize-none bg-transparent px-5 py-5 text-lg leading-relaxed text-foreground field-sizing-content placeholder:text-muted-foreground focus:outline-none sm:px-6"
            />
            {/* Piège à robots : invisible pour les visiteurs, doit rester vide. */}
            <div hidden>
                <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" />
            </div>

            <div className="border-t border-border p-5 sm:p-6">
                {wantsReply && (
                    <div className="mb-5">
                        <label htmlFor={`${id}-email`} className="text-sm font-medium">Your email</label>
                        <input id={`${id}-email`} name="email" type="email" required autoFocus maxLength={CONTACT_LIMITS.email} autoComplete="email" className="mt-2 h-12 w-full rounded-xl border border-border bg-background px-4 text-base focus:border-white/40 focus:outline-none" />
                        <p className="mt-2 text-sm text-muted-foreground">Only to answer you. <Link href="/privacy" prefetch={false} className="underline underline-offset-4 hover:text-foreground">Privacy</Link></p>
                    </div>
                )}
                <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                    <label className="inline-flex min-h-11 cursor-pointer items-center gap-3 text-sm text-foreground">
                        <input type="checkbox" checked={wantsReply} onChange={event => setWantsReply(event.target.checked)} className="h-5 w-5 shrink-0 accent-white" />
                        I want a reply
                    </label>
                    <button type="submit" disabled={status === 'sending'} className="btn-smooth h-12 rounded-full bg-foreground px-8 text-sm font-semibold text-background hover:bg-white disabled:opacity-60">
                        {status === 'sending' ? 'Sending…' : 'Send'}
                    </button>
                </div>
                <p role="alert" className="mt-3 text-sm text-rose-400 empty:hidden">
                    {status === 'limited' ? "That's a lot of messages in a short time, try again later" : status === 'error' ? "Your message didn't go through, try again in a bit" : null}
                </p>
            </div>
        </form>
    );
}
