"use client";

import { Film } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type ChangeEvent, type SubmitEvent } from "react";
import { ClipPlayer, type ClipPlayerHandle } from "@/components/clip-player";
import { GoogleButton } from "@/components/google-button";
import { SuggestInput } from "@/components/suggest-input";
import { api, ApiError, errorCode, useAccount } from "@/lib/account";
import { prepareVideo, type CleanVideo } from "@/lib/post-video";
import { MAX_WAITING, POST_MAX_ANIMATORS, POST_MAX_BYTES, POST_MAX_SECONDS, POST_TEXTS, CLIP_LINK } from "@/lib/posts";
import { captureFrame } from "@/lib/video-frame";

const card = "mt-10 rounded-2xl border border-border bg-card p-6 text-foreground md:p-7";
const label = "block text-sm font-medium text-foreground";
const field = "mt-2 w-full rounded-xl border border-border bg-card px-4 py-3 text-base text-foreground focus:border-white/40 focus:outline-none";
const mainButton = "btn-smooth inline-flex h-12 items-center rounded-full border border-white/15 bg-[#23232C] px-8 font-semibold text-foreground hover:border-white/30 hover:bg-[#2E2E3A] aria-disabled:opacity-60";
const link = "text-foreground underline underline-offset-4";
const LIMITS = `up to ${POST_MAX_SECONDS} seconds and ${POST_MAX_BYTES / 1e6} MB`;

/** D'où vient le clip : de l'anime lui-même, ou déjà découpé par quelqu'un d'autre. */
const ORIGINS = {
    anime: { choice: 'From the anime itself', ask: 'Season and episode', example: 'Season 2, episode 5' },
    online: { choice: 'I found it online', ask: 'Link to the clip', example: 'https://' },
};
type Origin = keyof typeof ORIGINS;

/** Ce qui se règle en changeant de fichier. */
const FILE_PROBLEMS: Record<string, string> = {
    missing: 'Choose a video first.',
    format: 'This file could not be read. Try an MP4 or a MOV.',
    codec: 'Some browsers cannot play this video. Export it again in H.264, the most common format.',
    long: `This video is too long. A clip can last ${LIMITS}.`,
    big: `This video is too heavy. A clip can be ${LIMITS}.`,
    image: 'The preview is not ready yet. Press play once, then send it again.',
    known: 'This exact video has already been sent.',
};
const PROBLEMS: Record<string, string> = {
    invalid: `One of the fields could not be read. A clip can have ${POST_MAX_ANIMATORS} animators at most.`,
    waiting: `You already have ${MAX_WAITING} clips waiting for an answer. You can post more after that.`,
    full: 'Too many clips are waiting for an answer right now. Please try again in a few days.',
    today: 'That is enough clips for today. Please come back tomorrow.',
    slow: 'Too many tries in a row. Please wait a minute.',
    closed: 'Posting is closed at the moment.',
    signin: 'You are signed out. Please sign in again, then send your clip.',
    network: 'The connection was lost. Please try again.',
};

/** « fetch » ne dit pas où en est l'envoi. */
function sendFile(path: string, file: Blob, signal: AbortSignal, onProgress?: (part: number) => void): Promise<void> {
    return new Promise((resolve, reject) => {
        if (signal.aborted) return reject(new ApiError(''));
        const request = new XMLHttpRequest();
        request.open('PUT', `/api/${path}`);
        request.setRequestHeader('Content-Type', file.type);
        request.responseType = 'json';
        request.upload.onprogress = ({ loaded, total }) => onProgress?.(loaded / total);
        request.onload = () => request.status === 200 ? resolve() : reject(new ApiError((request.response as { error?: string } | null)?.error ?? 'server'));
        request.onerror = () => reject(new ApiError('network'));
        request.onabort = () => reject(new ApiError(''));
        signal.addEventListener('abort', () => request.abort());
        request.send(file);
    });
}

type Video = CleanVideo & { video: Blob; url: string };

function Form({ onSent }: { onSent: () => void }) {
    const playerRef = useRef<ClipPlayerHandle>(null);
    const [video, setVideo] = useState<Video | null>(null);
    const [problem, setProblem] = useState('');
    const [unknown, setUnknown] = useState(false);
    const [origin, setOrigin] = useState<Origin | null>(null);
    /** Part déjà envoyée ; null quand rien ne part. */
    const [progress, setProgress] = useState<number | null>(null);
    const sending = useRef<AbortController | null>(null);
    const busy = progress !== null;

    // Le navigateur garde le fichier en mémoire tant que l'aperçu en a besoin.
    useEffect(() => () => { if (video) URL.revokeObjectURL(video.url); }, [video]);
    useEffect(() => {
        if (!busy) return;
        const stay = (event: BeforeUnloadEvent) => event.preventDefault();
        window.addEventListener('beforeunload', stay);
        return () => window.removeEventListener('beforeunload', stay);
    }, [busy]);

    const choose = async (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file) return;
        const made = await prepareVideo(file);
        if (typeof made === 'string') return setProblem(made);
        setProblem('');
        setVideo({ ...made, url: URL.createObjectURL(made.video) });
    };

    const submit = async (event: SubmitEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (busy) return;
        const texts = Object.fromEntries(new FormData(event.currentTarget));
        const preview = playerRef.current?.video;
        if (!video || !preview) return setProblem('missing');
        preview.pause();
        const image = await captureFrame(preview);
        if (!image) return setProblem('image');
        const { signal } = sending.current = new AbortController();
        setProblem('');
        setProgress(0);
        try {
            const { id } = await api<{ id: number }>('posts', 'POST', { ...texts, unknown, size: video.size });
            await sendFile(`posts/${id}/video`, video.video, signal, setProgress);
            await sendFile(`posts/${id}/image`, image, signal);
            onSent();
        } catch (error) {
            setProblem(errorCode(error));
            setProgress(null);
        }
    };

    const picker = <input type="file" accept="video/mp4,video/quicktime,.mp4,.m4v,.mov" aria-label={video ? 'Replace this video' : 'Choose a video'} onChange={event => void choose(event)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />;
    const optional = <span className="font-normal text-muted-foreground">(optional)</span>;
    const focus = "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-white";

    return (
        <form onSubmit={submit} className="mt-10 space-y-6">
            <fieldset disabled={busy} className="space-y-6">
                <div>
                    {video ? (
                        <>
                            <div className="overflow-hidden rounded-2xl border border-border bg-black">
                                <ClipPlayer ref={playerRef} primary key={video.url} clipId={0} src={video.url} poster="" width={video.width} height={video.height} title="Your clip" />
                            </div>
                            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-sm">
                                <p className="text-muted-foreground">Pause on the frame you want as its picture.</p>
                                <span className={`btn-smooth relative inline-flex min-h-11 items-center rounded-full border border-border bg-surface-muted px-5 font-medium text-foreground hover:border-white/35 ${focus}`}>Replace this video{picker}</span>
                            </div>
                        </>
                    ) : (
                        <div className={`btn-smooth relative flex flex-col items-center gap-2 rounded-2xl border border-dashed border-white/25 bg-card px-6 py-12 text-center hover:border-white/45 ${focus}`}>
                            <Film size={28} className="text-muted-foreground" aria-hidden="true" />
                            <span className="font-semibold text-foreground">Choose a video</span>
                            <span className="text-sm text-muted-foreground">MP4 or MOV, {LIMITS}. Its sound is removed.</span>
                            {picker}
                        </div>
                    )}
                    <p role="alert" className="mt-3 text-sm text-rose-400 empty:hidden">{FILE_PROBLEMS[problem]}</p>
                </div>
                <div>
                    <label htmlFor="post-title" className={label}>Anime</label>
                    <SuggestInput id="post-title" name="title" kind="s" required maxLength={POST_TEXTS.title} className={field} />
                </div>
                <div>
                    <label htmlFor="post-animators" className={label}>Animator <span className="font-normal text-muted-foreground">(with commas between several names)</span></label>
                    <SuggestInput id="post-animators" name="animators" kind="a" several required={!unknown} disabled={unknown} maxLength={POST_TEXTS.animators} className={`${field} disabled:opacity-40`} />
                    <label className="mt-1 inline-flex min-h-11 cursor-pointer items-center gap-3 text-sm text-muted-foreground">
                        <input type="checkbox" checked={unknown} onChange={event => setUnknown(event.target.checked)} className="h-5 w-5 shrink-0 accent-white" />
                        I don&apos;t know who animated it
                    </label>
                </div>
                <fieldset>
                    <legend className={label}>Where did you get this clip?</legend>
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                        {(Object.keys(ORIGINS) as Origin[]).map(id => (
                            <label key={id} className={`btn-smooth relative flex min-h-12 cursor-pointer items-center justify-center rounded-xl border px-4 text-sm font-medium ${focus} ${origin === id ? 'border-white bg-white text-black' : 'border-border bg-card text-foreground hover:border-white/35'}`}>
                                <input type="radio" name="origin" value={id} required checked={origin === id} onChange={() => setOrigin(id)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
                                {ORIGINS[id].choice}
                            </label>
                        ))}
                    </div>
                    {origin && (
                        <div key={origin} className="mt-4">
                            <label htmlFor="post-source" className={label}>{ORIGINS[origin].ask}{origin === 'anime' && <span className="font-normal text-muted-foreground"> (or the name of the movie)</span>}</label>
                            <input id="post-source" name="source" type={origin === 'online' ? 'url' : 'text'} required maxLength={POST_TEXTS.source} placeholder={ORIGINS[origin].example} autoComplete="off" className={field} />
                        </div>
                    )}
                </fieldset>
                <div>
                    <label htmlFor="post-note" className={label}>Anything to add? {optional}</label>
                    <textarea id="post-note" name="note" rows={3} maxLength={POST_TEXTS.note} placeholder="What to look at, how it was made…" className={`${field} block resize-y`} />
                </div>
                <div>
                    <label htmlFor="post-parent" className={label}>Goes with a clip on Sakugaa? {optional}</label>
                    <input id="post-parent" name="parent" inputMode="url" pattern={CLIP_LINK} title="The link of a clip on Sakugaa or Sakugabooru" placeholder="https://sakugaa.com/clips/…" autoComplete="off" className={field} />
                    <p className="mt-2 text-sm text-muted-foreground">Another version, its drawings, or what comes next. Each clip will show the other one.</p>
                </div>
                <label className="flex items-start gap-3 text-sm text-muted-foreground">
                    <input type="checkbox" required className="mt-0.5 h-5 w-5 shrink-0 accent-white" />
                    <span>I&apos;ve read the <Link href="/legal#posts" target="_blank" className={link}>rules</Link></span>
                </label>
            </fieldset>
            <div>
                <div className="flex flex-wrap items-center gap-3">
                    <button type="submit" aria-disabled={busy} className={`${mainButton} tabular-nums`}>{busy ? `Sending… ${Math.round(progress * 100)}%` : 'Send for approval'}</button>
                    {busy && <button type="button" onClick={() => sending.current?.abort()} className="min-h-11 px-3 text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground">Cancel</button>}
                </div>
                {busy && <div aria-hidden="true" className="mt-4 h-1.5 overflow-hidden rounded-full bg-surface-muted"><div className="h-full bg-white transition-[width] duration-300" style={{ width: `${progress * 100}%` }} /></div>}
                <p role="alert" className="mt-3 text-sm text-rose-400 empty:hidden">{problem && !FILE_PROBLEMS[problem] && (PROBLEMS[problem] ?? 'Your clip could not be sent. Please try again later.')}</p>
            </div>
        </form>
    );
}

/** « open » : tout le monde peut proposer un clip. Sinon, seulement l'administrateur. */
export function PostForm({ open }: { open: boolean }) {
    const account = useAccount();
    const [sent, setSent] = useState(false);
    if (account === undefined) return null;
    if (!open && !account?.admin) return <p className={card}>Posting is closed at the moment. You can still <Link href="/animations" className={link}>browse all the clips</Link>.</p>;
    if (!account) {
        return (
            <div className={card}>
                <p>Sign in to post a clip.</p>
                <p className="mt-2 mb-6 text-sm text-muted-foreground">Your name will be shown next to it. The site never gets your email or real name from Google.</p>
                <GoogleButton next="/posts/new" />
            </div>
        );
    }
    if (!account.name) return <p className={card}><Link href="/account?next=/posts/new" className={link}>Choose a name</Link> first: it is shown next to your clip.</p>;
    if (sent) {
        return (
            <div role="status" className={card}>
                <p className="text-lg font-bold">Thank you! I got your clip.</p>
                <p className="mt-2 text-muted-foreground">I&apos;ll check it before it goes on the site. The answer will be on your <Link href="/profile?view=posts" className={link}>profile page</Link>.</p>
                <button type="button" onClick={() => setSent(false)} className={`${mainButton} mt-6`}>Post another clip</button>
            </div>
        );
    }
    return <Form onSent={() => setSent(true)} />;
}
