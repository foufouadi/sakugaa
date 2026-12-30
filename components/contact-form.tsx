"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useId, useState, type CSSProperties, type ReactNode, type SubmitEvent } from "react";
import { CONTACT_LIMITS, CONTACT_TOPICS, type ContactTopic } from "@/lib/contact";

type Status = 'idle' | 'sending' | 'sent' | 'limited' | 'error';

const TOPICS = Object.keys(CONTACT_TOPICS) as ContactTopic[];

/** Les trois trous d'une feuille d'animation : c'est par là qu'elle tient sur la table. */
const Pegs = () => (
    <div aria-hidden="true" className="flex items-center justify-center gap-10 pt-5 sm:gap-16">
        {["w-12", "w-3.5", "w-12"].map((width, index) => <span key={index} className={`h-3.5 rounded-full bg-background shadow-[inset_0_2px_3px_rgb(0_0_0/0.9),0_1px_0_white] ${width}`} />)}
    </div>
);

/** Une feuille posée sur une autre. « pencil » : couleur du crayon. */
const Sheet = ({ pencil, children }: { pencil: string; children: ReactNode }) => (
    <div className="relative text-[#17171B]" style={{ '--pencil': pencil } as CSSProperties}>
        <div aria-hidden="true" className="absolute inset-0 rotate-[1.6deg] rounded-md bg-[#C9C7C0]" />
        <div className="relative rounded-md bg-[#F2F1ED] shadow-[0_24px_60px_-20px_rgb(0_0_0/0.8)]">
            <Pegs />
            {children}
        </div>
    </div>
);

/** Trait fait à la main. */
const Stroke = ({ d, className }: { d: string; className: string }) => (
    <svg viewBox="0 0 100 10" preserveAspectRatio="none" fill="none" aria-hidden="true" className={className}>
        <path d={d} stroke="var(--pencil)" strokeWidth="3" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
);

/** Un message, et rien d'autre à remplir. L'adresse n'est demandée qu'à ceux qui veulent une réponse. */
export function ContactForm() {
    const id = useId();
    const [status, setStatus] = useState<Status>('idle');
    const [topic, setTopic] = useState<ContactTopic>('opinion');
    const [wantsReply, setWantsReply] = useState(false);
    const { question, hint, pencil } = CONTACT_TOPICS[topic];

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
            <Sheet pencil={pencil}>
                <div role="status" className="flex min-h-[27rem] flex-col items-start justify-center p-7 sm:p-10">
                    <p className="text-4xl font-bold tracking-tight sm:text-5xl">
                        Got it, thanks!
                        <Stroke d="M1 6C18 1 30 9 48 5S80 2 99 5" className="mt-2 h-3 w-full" />
                    </p>
                    <p className="mt-6 text-lg text-[#5F5E59]">{wantsReply ? "I'll answer you by email" : "I'll read it soon"}</p>
                    <button type="button" onClick={() => { setStatus('idle'); setWantsReply(false); }} className="mt-8 min-h-11 font-semibold underline decoration-[var(--pencil)] decoration-2 underline-offset-[6px] focus-visible:outline-[#17171B]">
                        Write something else
                    </button>
                </div>
            </Sheet>
        );
    }

    return (
        <Sheet pencil={pencil}>
            <form onSubmit={submit} className="p-5 pt-6 sm:p-8 sm:pt-7">
                <label htmlFor={`${id}-message`} className="block text-2xl font-bold tracking-tight sm:text-[1.75rem]">{question}</label>

                <fieldset className="mt-3 flex flex-wrap gap-x-5 sm:gap-x-6">
                    <legend className="sr-only">What is it about?</legend>
                    {TOPICS.map(key => (
                        <label key={key} className={`relative inline-flex min-h-11 cursor-pointer items-center rounded text-[0.95rem] transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[#17171B] ${topic === key ? 'font-bold' : 'font-medium text-[#5F5E59] hover:text-[#17171B]'}`}>
                            <input type="radio" name="topic" value={key} checked={topic === key} onChange={() => setTopic(key)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
                            {CONTACT_TOPICS[key].label}
                            {topic === key && <Stroke d="M1 6C20 2 34 8 52 5S84 3 99 6" className="absolute inset-x-0 bottom-0.5 h-2 w-full" />}
                        </label>
                    ))}
                </fieldset>

                {/* Le cadre de la feuille prend la couleur du crayon quand on écrit : c'est lui qui montre où l'on est. */}
                <div className="mt-4 rounded-lg border-2 border-[#A9BCD8] transition-colors focus-within:border-[var(--pencil)]">
                    <textarea
                        id={`${id}-message`}
                        name="message"
                        required
                        rows={6}
                        maxLength={CONTACT_LIMITS.message}
                        placeholder={hint}
                        className="block min-h-48 w-full resize-none bg-transparent p-4 text-lg leading-relaxed caret-[var(--pencil)] outline-none! field-sizing-content placeholder:text-[#6B6A65] sm:p-5"
                    />
                </div>
                {/* Piège à robots : invisible pour les visiteurs, doit rester vide. */}
                <div hidden>
                    <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" />
                </div>

                {wantsReply && (
                    <div className="mt-5">
                        <label htmlFor={`${id}-email`} className="text-sm font-semibold">Your email</label>
                        <input id={`${id}-email`} name="email" type="email" required autoFocus maxLength={CONTACT_LIMITS.email} autoComplete="email" className="mt-1 block h-11 w-full border-b-2 border-[#A9BCD8] bg-transparent text-lg caret-[var(--pencil)] outline-none! transition-colors focus:border-[var(--pencil)]" />
                        <p className="mt-2 text-sm text-[#5F5E59]">Only to answer you, <Link href="/privacy" prefetch={false} className="underline underline-offset-4 hover:text-[#17171B]">privacy</Link></p>
                    </div>
                )}

                <div className="mt-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                    <label className="relative inline-flex min-h-11 cursor-pointer items-center gap-3 rounded text-[0.95rem] font-medium has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-4 has-[:focus-visible]:outline-[#17171B]">
                        <input type="checkbox" checked={wantsReply} onChange={event => setWantsReply(event.target.checked)} className="peer absolute inset-0 h-full w-full cursor-pointer opacity-0" />
                        <span aria-hidden="true" className="h-6 w-10 rounded-full bg-[#8B8A84] p-0.5 transition-colors after:block after:h-5 after:w-5 after:rounded-full after:bg-white after:transition-transform peer-checked:bg-[var(--pencil)] peer-checked:after:translate-x-4" />
                        I want a reply
                    </label>
                    <button type="submit" disabled={status === 'sending'} className="group btn-smooth inline-flex h-12 items-center gap-3 rounded-full bg-[#17171B] pl-7 pr-5 font-semibold text-white hover:bg-black focus-visible:outline-[#17171B] disabled:opacity-60">
                        {status === 'sending' ? 'Sending…' : 'Send'}
                        <ArrowRight size={18} aria-hidden="true" className="transition-transform group-hover:translate-x-1 motion-reduce:transform-none" />
                    </button>
                </div>
                <p role="alert" className="mt-3 text-sm font-medium text-[#B3261E] empty:hidden">
                    {status === 'limited' ? "That's a lot of messages in a short time, try again later" : status === 'error' ? "Your message didn't go through, try again in a bit" : null}
                </p>
            </form>
        </Sheet>
    );
}
