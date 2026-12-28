"use client";

import { Check, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type SubmitEvent } from "react";
import { SuggestInput } from "@/components/suggest-input";
import { api, errorCode } from "@/lib/account";
import { CLIP_END, clock, NOTE_MAX, parsePart, parseTag } from "@/lib/clip-tags";
import { closeParts, usePartPanel } from "@/lib/part-panel";
import { pagePlayer } from "@/lib/player-link";

interface ClipPartsProps {
    clipId: number;
    title: string;
    image: string;
    /** Animateurs déjà connus pour ce clip. */
    artists: string[];
}

/** La dernière image choisie fait partie du passage : il s'arrête juste après son milieu. */
const JUST_AFTER = 0.002;
const chip = "btn-smooth min-h-10 md:min-h-9 px-3.5 rounded-full border text-sm font-medium touch-manipulation";
const field = "h-12 w-full rounded-full border border-border bg-background px-5 text-base text-foreground placeholder:text-muted-foreground focus:border-white/35 focus:outline-none";
const pretty = (tag: string) => tag.replace(/_/g, ' ');

const problems: Record<string, string> = {
    waiting: 'You already have a lot of these waiting for an answer. Please try again once they are checked.',
    full: 'Too many are waiting right now. Please try again tomorrow.',
    day: 'That\'s a lot for one day, thank you! Please come back tomorrow.',
    slow: 'You are going a bit fast. Please try again in a minute.',
};

function Panel({ clipId, title, image, artists }: ClipPartsProps) {
    const { artist, extra } = usePartPanel();
    const id = useId();
    const names = [...new Set([...artists, ...extra])];
    /** null : quelqu'un d'autre, dont le nom est écrit. */
    const [chosen, setChosen] = useState<string | null>(artist || (names.length === 1 ? names[0]! : names.length ? '' : null));
    const [start, setStart] = useState(0);
    const [stop, setStop] = useState(CLIP_END);
    const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
    const [problem, setProblem] = useState('');
    const rowRef = useRef<HTMLDivElement>(null);
    const noteRef = useRef<HTMLInputElement>(null);

    // La vidéo et ces boutons ensemble à l'écran.
    useEffect(() => { rowRef.current?.scrollIntoView({ block: 'end', behavior: 'smooth' }); }, []);

    const mark = (set: (time: number) => void, after: number) => () => {
        const time = pagePlayer.now?.();
        if (time === undefined) return;
        set(time + after);
        setState('idle');
        setProblem('');
    };
    const submit = async (event: SubmitEvent<HTMLFormElement>) => {
        event.preventDefault();
        const name = chosen ?? parseTag(new FormData(event.currentTarget).get('artist'));
        if (!name) return setProblem(chosen === null ? 'Please write the name of the animator in plain letters.' : 'Please choose the animator.');
        if (start === 0 && stop === CLIP_END) return setProblem('Move the video, then press “Start here” or “End here”.');
        if (!parsePart(start, stop)) return setProblem('The end comes before the start.');
        setState('sending');
        setProblem('');
        try {
            await api('tags/part', 'POST', { clip: clipId, title, image, artist: name, start, stop, note: noteRef.current?.value ?? '' });
            // Le suivant commence souvent là où celui-ci finit.
            setStart(stop === CLIP_END ? 0 : stop);
            setStop(CLIP_END);
            if (noteRef.current) noteRef.current.value = '';
            if (names.length > 1) setChosen('');
            setState('sent');
        } catch (error) {
            setState('idle');
            setProblem(problems[errorCode(error)] ?? 'This did not work. Please try again.');
        }
    };

    return (
        <form onSubmit={event => void submit(event)} aria-labelledby={`${id}-title`} className="rounded-2xl border border-border bg-card p-4 md:p-5">
            <div className="flex items-center justify-between gap-4">
                <h2 id={`${id}-title`} className="text-base font-bold text-foreground">Who animated this part?</h2>
                <button type="button" onClick={closeParts} aria-label="Close" className="btn-smooth -my-2 -mr-2 grid h-11 w-11 shrink-0 place-items-center rounded-full text-muted-foreground hover:text-foreground"><X size={18} aria-hidden="true" /></button>
            </div>

            {names.length > 0 && (
                <div role="group" aria-label="Animator" className="mt-2 flex flex-wrap gap-2">
                    {[...names, null].map(name => (
                        <button key={name ?? 'other'} type="button" aria-pressed={name === chosen} onClick={() => { setChosen(name); setState('idle'); setProblem(''); }}
                            className={`${chip} ${name === chosen ? 'border-white bg-white text-black' : 'border-border text-muted-foreground hover:border-white/35 hover:text-foreground'}`}>
                            {name === null ? 'Someone else' : pretty(name)}
                        </button>
                    ))}
                </div>
            )}
            {chosen === null && <div className="relative z-10 mt-3"><SuggestInput id={`${id}-artist`} kind="a" name="artist" aria-label="Name of the animator" placeholder="Name of the animator" maxLength={40} className={field} /></div>}

            <p className="mt-3 text-sm text-muted-foreground">Move the video to the right moment, then press:</p>
            <div ref={rowRef} className="mt-2 grid scroll-mb-24 grid-cols-2 gap-2 md:scroll-mb-8">
                {([['Start here', start === 0 ? 'the beginning' : clock(start), mark(setStart, 0)], ['End here', stop === CLIP_END ? 'the end' : clock(stop), mark(setStop, JUST_AFTER)]] as const).map(([label, value, onClick]) => (
                    <button key={label} type="button" onClick={onClick} className="btn-smooth min-h-14 rounded-2xl border border-white/25 bg-surface-muted px-3 py-2 text-foreground hover:border-white/50 touch-manipulation">
                        <span className="block text-sm font-semibold">{label}</span>
                        <span aria-live="polite" className="block text-xs tabular-nums text-muted-foreground">{value}</span>
                    </button>
                ))}
            </div>

            <input ref={noteRef} type="text" aria-label="How do you know?" placeholder="How do you know? (optional)" maxLength={NOTE_MAX} autoComplete="off" className={`${field} mt-3`} />
            <button type="submit" disabled={state === 'sending'} className="btn-smooth mt-3 h-11 w-full rounded-full bg-foreground px-6 text-sm font-semibold text-background hover:bg-white disabled:opacity-60 sm:w-auto touch-manipulation">
                {state === 'sending' ? 'Sending…' : 'Send'}
            </button>
            {state === 'sent' && <p role="status" className="mt-3 flex items-start gap-2 text-sm text-foreground"><Check size={16} className="mt-0.5 shrink-0 text-emerald-400" aria-hidden="true" /> Thanks! It will show under the video once I&apos;ve checked it. You can add another part.</p>}
            {problem && <p role="alert" className="mt-3 text-sm text-rose-400">{problem}</p>}
        </form>
    );
}

export function ClipParts(props: ClipPartsProps) {
    const { clip, artist } = usePartPanel();
    // En quittant le clip, le panneau se referme.
    useEffect(() => closeParts, []);
    return clip === props.clipId ? <Panel key={artist} {...props} /> : null;
}
