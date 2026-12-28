"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { quietButton } from "@/components/account-panel";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { api, markSeen } from "@/lib/account";
import { postImage, REFUSALS, type PostStatus, type Refusal } from "@/lib/posts";

interface MyPost { id: number; status: PostStatus; title: string; animators: string; file: string | null; reason: Refusal | null; seen: boolean }

const answer = ({ status, reason }: MyPost) => status === 'waiting' ? 'Waiting to be checked. Only you can see it.'
    : status === 'published' ? 'Online.' : `Not accepted. ${reason ? REFUSALS[reason] : ''}`;

/** Clips proposés par ce compte, et la réponse à chacun. Les afficher les marque comme lues. */
export function MyPosts({ posting }: { posting: boolean }) {
    const [posts, setPosts] = useState<MyPost[] | null>(null);
    const [removing, setRemoving] = useState<MyPost | null>(null);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        api<{ posts: MyPost[] }>('posts').then(({ posts }) => {
            setPosts(posts);
            if (posts.some(post => !post.seen)) void markSeen('posts');
        }, () => undefined);
    }, []);

    if (!posts || (!posts.length && !posting)) return null;
    const remove = ({ id }: MyPost) => {
        setFailed(false);
        api(`posts/${id}`, 'DELETE').then(() => setPosts(posts.filter(post => post.id !== id)), () => setFailed(true));
    };

    return (
        <section className="rounded-2xl border border-border bg-card p-6 md:p-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-bold text-foreground">Your clips</h2>
                {posting && <Link href="/posts/new" prefetch={false} className={quietButton}>Post a clip</Link>}
            </div>
            {posts.length === 0 && <p className="mt-3 text-sm text-muted-foreground">Nothing yet. Share an animated cut you love: once it has been checked, everyone can watch it.</p>}
            <ul className="mt-5 space-y-4 empty:hidden">
                {posts.map(post => (
                    <li key={post.id} className="flex items-start gap-4">
                        {post.file && <img src={postImage(post.file)} alt="" width={112} height={63} loading="lazy" className="aspect-video w-28 shrink-0 rounded-lg bg-white/5 object-cover" />}
                        <span className="min-w-0 flex-1 text-sm">
                            {post.status === 'published'
                                ? <Link href={`/clips/${post.id}`} prefetch={false} className="font-semibold text-foreground underline decoration-white/30 underline-offset-4 [overflow-wrap:anywhere] hover:decoration-white">{post.title}</Link>
                                : <strong className="text-foreground [overflow-wrap:anywhere]">{post.title}</strong>}
                            {!post.seen && <span className="ml-2 inline-block h-2 w-2 rounded-full bg-rose-500"><span className="sr-only">New</span></span>}
                            <span className="mt-1 block text-muted-foreground">{answer(post)}</span>
                            <button type="button" onClick={() => setRemoving(post)} aria-label={`Remove ${post.title}`} className="min-h-11 pr-3 text-muted-foreground underline underline-offset-4 hover:text-foreground">Remove</button>
                        </span>
                    </li>
                ))}
            </ul>
            <p role="alert" className="mt-4 text-sm text-rose-400 empty:hidden">{failed && 'This did not work. Please try again.'}</p>
            {removing && (
                <ConfirmDialog title="Remove this clip?" text={removing.status === 'published' ? 'It will leave the site for good, with its comments.' : 'It will be deleted for good.'} action="Remove" onConfirm={() => remove(removing)} onClose={() => setRemoving(null)} />
            )}
        </section>
    );
}
