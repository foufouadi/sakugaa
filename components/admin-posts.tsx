"use client";

import { Play } from "lucide-react";
import Link from "next/link";
import { useRef, useState, type SubmitEvent } from "react";
import { button, Card, duration, fmt, moment, Nothing, plural, Section, Segments } from "@/components/admin-ui";
import { ClipPlayer, type ClipPlayerHandle } from "@/components/clip-player";
import { api, errorCode, useAccount } from "@/lib/account";
import { CLIP_LINK, POST_TEXTS, postImage, postVideo, REFUSALS, type Refusal } from "@/lib/posts";
import { captureFrame } from "@/lib/video-frame";
import type { PostList, PostRow } from "@/server/posts";

const REASONS: Record<Refusal, string> = {
    animation: 'Ce n\'est pas un plan animé',
    quality: 'Qualité trop basse',
    known: 'Déjà sur le site',
    long: 'Trop long, ou plusieurs scènes',
    rights: 'Droits d\'auteur',
    rules: 'Contraire aux règles',
};
const FIELDS = [{ name: 'title', label: 'Anime' }, { name: 'animators', label: 'Animateur' }, { name: 'source', label: 'Origine' }] as const;
const field = "min-h-11 w-full min-w-0 rounded-xl border border-border bg-background px-3 text-base text-foreground focus:border-white/40 focus:outline-none md:min-h-9 md:text-sm";
const problemText = (code: string) => code === 'missing' ? 'Ce clip a changé entre-temps. Recharge la page.' : code === 'recent' ? 'Reconnecte-toi d\'abord.' : `Ça n'a pas marché (${code}).`;

function Post({ post, onDone }: { post: PostRow; onDone: () => Promise<void> }) {
    const playerRef = useRef<ClipPlayerHandle>(null);
    const [watching, setWatching] = useState(false);
    const online = post.status === 'published';
    // Une autre adresse avant la publication : l'image a pu changer entre les deux.
    const [picture, setPicture] = useState(`${postImage(post.file)}${online ? '' : '?'}`);
    const [reason, setReason] = useState<Refusal | 'block' | ''>('');
    const [note, setNote] = useState('');
    const own = useAccount()?.id === post.userId;

    const act = async (path: string, body?: unknown, done = '') => {
        setNote('');
        try {
            await api(`admin/${path}`, 'POST', body);
            setNote(done);
            await onDone();
        } catch (error) {
            setNote(problemText(errorCode(error)));
        }
    };
    const save = (event: SubmitEvent<HTMLFormElement>) => {
        event.preventDefault();
        void act(`posts/${post.id}/${online ? 'edit' : 'publish'}`, Object.fromEntries(new FormData(event.currentTarget)), 'Enregistré.');
    };
    /** L'image à l'écran remplace celle choisie par le visiteur. */
    const takePicture = async () => {
        const image = playerRef.current && await captureFrame(playerRef.current.video);
        const saved = image && await fetch(`/api/admin/posts/${post.id}/image`, { method: 'PUT', headers: { 'Content-Type': image.type }, body: image }).catch(() => null);
        if (saved?.ok) setPicture(`${postImage(post.file)}?${Date.now()}`);
        setNote(saved?.ok ? 'C\'est la nouvelle image de la carte.' : problemText('image'));
    };

    return (
        <li className="min-w-0">
            {watching ? (
                <div className="overflow-hidden rounded-xl bg-black">
                    <ClipPlayer ref={playerRef} primary clipId={post.id} src={postVideo(post.file)} poster={picture} width={post.width} height={post.height} title={post.title} />
                </div>
            ) : (
                <button type="button" onClick={() => setWatching(true)} aria-label={`Regarder ${post.title}`} className="group relative block w-full overflow-hidden rounded-xl bg-white/5">
                    <img src={picture} alt="" width={640} height={360} loading="lazy" className="aspect-video w-full object-cover" />
                    <span className="absolute inset-0 flex items-center justify-center bg-black/25 transition-colors group-hover:bg-black/10"><Play size={40} fill="currentColor" className="text-white" aria-hidden="true" /></span>
                </button>
            )}
            <p className="mt-2 text-[13px] text-muted-foreground">
                De {post.name}, le {moment.format(new Date(post.createdAt * 1000))} · {duration(Math.max(1, Math.round(post.seconds)))} · {post.width} × {post.height} · {(post.size / 1e6).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Mo
            </p>
            <form onSubmit={save} className="mt-2 space-y-2">
                {FIELDS.map(({ name, label }) => (
                    <label key={name} className="grid grid-cols-[5.5rem_1fr] items-center gap-2 text-[13px] text-muted-foreground">
                        {label}
                        <input name={name} defaultValue={post[name]} required={name === 'title'} maxLength={POST_TEXTS[name]} autoComplete="off" spellCheck={false} className={field} />
                    </label>
                ))}
                <label className="grid grid-cols-[5.5rem_1fr] items-center gap-2 text-[13px] text-muted-foreground">
                    Détails
                    <textarea name="note" defaultValue={post.note} rows={post.note ? 3 : 1} maxLength={POST_TEXTS.note} spellCheck={false} className={`${field} py-2`} />
                </label>
                <label className="grid grid-cols-[5.5rem_1fr] items-center gap-2 text-[13px] text-muted-foreground">
                    Clip lié
                    <input name="parent" defaultValue={post.parent ?? ''} pattern={CLIP_LINK} title="Le lien ou le numéro d'un clip" autoComplete="off" className={field} />
                </label>
                {post.parent && <Link href={`/clips/${post.parent}`} prefetch={false} target="_blank" className="inline-flex min-h-9 items-center text-[13px] text-foreground underline underline-offset-4">Voir le clip lié</Link>}
                <div className="flex flex-wrap gap-2 pt-1">
                    <button type="submit" className={online ? button : `${button} !border-white bg-white !text-black`}>{online ? 'Enregistrer' : 'Publier'}</button>
                    {online && <Link href={`/clips/${post.id}`} prefetch={false} className={button}>Voir la page</Link>}
                    {!online && watching && <button type="button" onClick={() => void takePicture()} className={button}>Prendre l&apos;image à l&apos;écran pour la carte</button>}
                </div>
                <div className="flex flex-wrap gap-2">
                    <select value={reason} onChange={event => setReason(event.target.value as typeof reason)} aria-label={online ? 'Raison du retrait' : 'Raison du refus'} className={`${field} flex-1 basis-48`}>
                        <option value="">{online ? 'Retirer du site…' : 'Refuser…'}</option>
                        {(Object.keys(REASONS) as Refusal[]).map(id => <option key={id} value={id}>{REASONS[id]}</option>)}
                        {!own && <option value="block">Bloquer le compte de {post.name}</option>}
                    </select>
                    {reason && (
                        <button type="button" onClick={() => void (reason === 'block' ? act(`users/${post.userId}/ban`) : act(`posts/${post.id}/refuse`, { reason }))} className={`${button} !border-rose-400/50 !text-rose-300`}>
                            {reason === 'block' ? 'Bloquer' : online ? 'Retirer' : 'Refuser'}
                        </button>
                    )}
                </div>
                {reason && (
                    <p className="text-[13px] text-muted-foreground">
                        {reason === 'block'
                            ? `${post.name} ne pourra plus se connecter. Ses clips et ses commentaires seront cachés. Ta page de compte permet de le débloquer.`
                            : `${post.name} lira : « ${REFUSALS[reason]} » ${online ? 'La page, la vidéo et les commentaires seront effacés.' : 'La vidéo sera effacée.'}`}
                    </p>
                )}
            </form>
            <p role="status" className="mt-2 text-[13px] text-foreground empty:hidden">{note}</p>
        </li>
    );
}

/** Clips proposés par les visiteurs : rien n'est visible sur le site avant « Publier ». */
export function AdminPosts({ list, onDone }: { list: PostList | null; onDone: () => Promise<void> }) {
    const [older, setOlder] = useState<PostRow[]>([]);
    const [problem, setProblem] = useState('');
    if (!list) return null;
    const published = [...list.published, ...older.filter(post => !list.published.some(({ id }) => id === post.id))];
    const run = (work: Promise<void>) => { setProblem(''); work.catch(error => setProblem(errorCode(error))); };
    const more = () => run(api<PostList>(`admin/posts?before=${published.at(-1)?.decidedAt}`).then(next => setOlder([...older, ...next.published])));
    const grid = "mt-4 grid grid-cols-1 gap-x-6 gap-y-8 md:grid-cols-2 xl:grid-cols-3";

    return (
        <Section title="Clips proposés par les visiteurs" hint="Personne d'autre que toi et leur auteur ne les voit avant « Publier ». Corrige les noms si besoin : ils mènent aux pages de l'anime et de l'animateur.">
            <Card>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
                    Qui peut en proposer ?
                    <div className="w-72"><Segments label="Qui peut en proposer ?" choices={[{ id: 'close', label: 'Moi seulement' }, { id: 'open', label: 'Tout le monde' }]} value={list.open ? 'open' : 'close'} onChange={choice => run(api(`admin/posts/${choice}`, 'POST').then(onDone))} /></div>
                </div>
                {problem && <p role="alert" className="mt-3 text-sm text-rose-400">{problemText(problem)}</p>}
                {list.waiting.length ? (
                    <>
                        <h3 className="mt-6 text-sm font-bold text-foreground">{plural(list.waiting.length, 'clip attend', 'clips attendent')} ta réponse</h3>
                        <ul className={grid}>{list.waiting.map(post => <Post key={post.id} post={post} onDone={onDone} />)}</ul>
                    </>
                ) : <Nothing>Aucun clip n&apos;attend ta réponse. <Link href="/posts/new" prefetch={false} className="text-foreground underline underline-offset-4">En proposer un</Link></Nothing>}
                {published.length > 0 && (
                    <details className="mt-6 border-t border-border pt-2">
                        <summary className="min-h-11 cursor-pointer content-center text-sm text-muted-foreground hover:text-foreground">{plural(list.count, 'clip publié', 'clips publiés')}, {fmt(list.stored / 1e6)} Mo en tout</summary>
                        <ul className={grid}>{published.map(post => <Post key={post.id} post={post} onDone={() => { setOlder([]); return onDone(); }} />)}</ul>
                        {published.length < list.count && <button type="button" onClick={more} className={`${button} mt-6`}>Voir plus ({list.count - published.length})</button>}
                    </details>
                )}
            </Card>
        </Section>
    );
}
