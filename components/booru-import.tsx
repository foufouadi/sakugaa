"use client";

import { useEffect, useState } from "react";
import type { ClipCardData } from "@/app/type/sakugabooru";
import { errorCode } from "@/lib/account";
import { BOORU_NAME, MAX_FAVORITES } from "@/lib/account-rules";
import { type Added, checkBooru, follow, importedClips, missingFrom, readBooru, stopFollowing, useFollowed } from "@/lib/booru-favorites";

const ERRORS: Record<string, string> = {
    slow: 'Too many tries. Wait a minute and try again.',
    booru: 'Sakugabooru isn\'t answering right now. Please try again later.',
    invalid: 'That doesn\'t look like a Sakugabooru username.',
};
const FAILED = 'That didn\'t go through. Please try again later.';
const clipsOf = (count: number) => `${count} clip${count === 1 ? '' : 's'}`;
const result = ({ added, left }: Added) => `${clipsOf(added)} added.${left ? ` ${left} didn't fit: your list holds ${MAX_FAVORITES}.` : ''}`;
const primary = "btn-smooth h-11 px-6 rounded-full bg-foreground text-background text-sm font-semibold hover:bg-white touch-manipulation disabled:opacity-50";
const plain = "btn-smooth h-11 px-6 rounded-full border border-white/15 text-sm font-semibold text-foreground hover:border-white/35 touch-manipulation disabled:opacity-50";

/** Les derniers clips likés : on reconnaît son compte à ses clips, pas à un nombre. */
function Latest({ clips }: { clips: ClipCardData[] }) {
    return (
        <div>
            <p className="text-sm text-muted-foreground">{clips.length > 1 ? 'Last ones liked there:' : 'Liked there:'}</p>
            <ul className="mt-3 grid gap-2 sm:grid-cols-5 sm:gap-3">
                {clips.map(clip => (
                    <li key={clip.id} className="flex min-w-0 items-center gap-3 sm:block">
                        <span className="block w-20 shrink-0 aspect-video overflow-hidden rounded-lg bg-white/5 sm:w-full">
                            <img src={clip.poster} alt="" className={`h-full w-full object-cover ${clip.explicit ? 'blur-md scale-110' : ''}`} />
                        </span>
                        <span className="min-w-0 sm:mt-2 sm:block">
                            <span className="block truncate text-xs font-semibold text-foreground" title={clip.title}>{clip.title}</span>
                            <span className="block truncate text-xs text-muted-foreground" title={clip.animators}>{clip.animators || 'Unknown animator'}</span>
                        </span>
                    </li>
                ))}
            </ul>
        </div>
    );
}

/** Recopie les favoris publics d'un compte Sakugabooru, d'après son seul pseudo. */
export function BooruImport() {
    const followed = useFollowed();
    const [open, setOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState('');
    /** Trouvés mais pas encore ajoutés : une faute dans le pseudo donnerait les favoris de quelqu'un d'autre. */
    const [found, setFound] = useState<{ name: string; clips: ClipCardData[]; missing: number } | null>(null);
    const [stopping, setStopping] = useState(false);
    const active = followed && !followed.stopped ? followed : null;
    const name = active?.name;

    useEffect(() => {
        if (!name) return;
        let gone = false;
        checkBooru().then(done => { if ((done.added || done.left) && !gone) setMessage(result(done)); }, () => undefined);
        return () => { gone = true; };
    }, [name]);

    if (followed === undefined) return null;

    const run = async (task: () => Promise<void>) => {
        setBusy(true);
        try {
            await task();
        } catch (error) {
            setMessage(ERRORS[errorCode(error)] ?? FAILED);
        }
        setBusy(false);
    };
    const search = (wanted: string) => run(async () => {
        if (!BOORU_NAME.test(wanted)) return setMessage(ERRORS.invalid!);
        setMessage('Looking…');
        const clips = await readBooru(wanted, undefined, count => setMessage(`Looking… ${clipsOf(count)} so far.`));
        setMessage(clips.length ? '' : `No favorites found for “${wanted}”. Check the spelling.`);
        if (clips.length) setFound({ name: wanted, clips, missing: missingFrom(clips) });
    });
    const add = () => run(async () => {
        if (!found) return;
        setMessage('Adding…');
        const done = await follow(found.name, found.clips);
        setFound(null);
        setOpen(false);
        setMessage(result(done));
    });

    const status = <p role="status" className="text-sm text-muted-foreground empty:hidden">{message}</p>;
    if (active && stopping) {
        const { ids, unsure } = importedClips(active);
        const stop = (remove: boolean) => run(async () => {
            const removed = await stopFollowing(remove);
            setStopping(false);
            setMessage(remove ? `Stopped. ${clipsOf(removed)} removed.` : 'Stopped. The clips already here stay.');
        });
        return (
            <div className="mt-6 max-w-xl p-5 rounded-3xl border border-border bg-card space-y-4">
                <p className="text-sm text-foreground">
                    New favorites from <span className="font-semibold">{active.name}</span> won&apos;t show up here anymore.
                    {ids.length > 0 && ' What about the clips already imported?'}
                </p>
                {ids.length > 0 && (
                    <p className="text-sm text-muted-foreground">
                        {unsure ? 'Removing them may also take out some you had already saved here yourself.' : 'The ones you had saved here yourself stay either way.'}
                    </p>
                )}
                <div className="flex flex-wrap gap-3">
                    <button type="button" onClick={() => void stop(false)} disabled={busy} className={primary}>{ids.length ? 'Keep the clips' : 'Stop'}</button>
                    {ids.length > 0 && <button type="button" onClick={() => void stop(true)} disabled={busy} className={plain}>Remove {clipsOf(ids.length)}</button>}
                </div>
                {status}
                <button type="button" onClick={() => { setStopping(false); setMessage(''); }} disabled={busy} className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground touch-manipulation">Cancel</button>
            </div>
        );
    }
    if (active) {
        return (
            <div className="mt-6 space-y-2">
                <p className="text-sm text-muted-foreground">
                    New favorites from <span className="font-semibold text-foreground">{active.name}</span> on Sakugabooru show up here too.{' '}
                    <button type="button" onClick={() => { setStopping(true); setMessage(''); }} className="underline underline-offset-4 hover:text-foreground touch-manipulation">Stop</button>
                </p>
                {status}
            </div>
        );
    }
    if (!open) {
        return (
            <div className="mt-6 space-y-3">
                <button type="button" onClick={() => { setOpen(true); setMessage(''); }} className={plain}>Import from Sakugabooru</button>
                {status}
            </div>
        );
    }
    return (
        <div className="mt-6 max-w-xl p-5 rounded-3xl border border-border bg-card space-y-4">
            {found ? (
                <>
                    <p className="text-sm text-foreground">
                        Found {found.clips.length < MAX_FAVORITES ? clipsOf(found.clips.length) : `the latest ${MAX_FAVORITES} clips`} in the favorites of <span className="font-semibold">{found.name}</span>.
                        {found.missing < found.clips.length && ` ${found.missing ? `${found.missing} not in your list yet.` : 'They are all in your list already.'}`}
                    </p>
                    <Latest clips={found.clips.slice(0, 5)} />
                    <div className="flex flex-wrap gap-3">
                        <button type="button" onClick={() => void add()} disabled={busy} className={primary}>{found.missing ? `Add ${clipsOf(found.missing)}` : 'Keep them in sync'}</button>
                        <button type="button" onClick={() => { setFound(null); setMessage(''); }} disabled={busy} className={plain}>Not me</button>
                    </div>
                </>
            ) : (
                <form onSubmit={event => { event.preventDefault(); void search(String(new FormData(event.currentTarget).get('booru') ?? '').trim()); }}>
                    <label htmlFor="booru" className="text-sm font-semibold text-foreground">Your Sakugabooru username</label>
                    <div className="mt-2 flex flex-wrap gap-3">
                        <input id="booru" name="booru" required maxLength={40} autoComplete="off" autoCapitalize="none" spellCheck={false} disabled={busy} className="flex-1 min-w-48 h-11 rounded-full border border-border bg-background px-5 text-base text-foreground focus:border-white/40 focus:outline-none" />
                        <button type="submit" disabled={busy} className={primary}>Find my favorites</button>
                    </div>
                    <p className="mt-3 text-sm text-muted-foreground">No password needed, favorites are public there. The ones you add here aren&apos;t sent to Sakugabooru.</p>
                </form>
            )}
            {status}
            <button type="button" onClick={() => { setOpen(false); setFound(null); setMessage(''); }} disabled={busy} className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground touch-manipulation">Close</button>
        </div>
    );
}
