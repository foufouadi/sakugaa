"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/avatar";
import { CommentBody } from "@/components/comments";
import { api, markSeen } from "@/lib/account";

interface Reply { id: number; clipId: number; body: string; createdAt: number; name: string; avatar: string | null; seen: boolean }
/** Calage signalé par cette personne, et corrigé depuis. */
interface Fixed { pair: string; clipId: number; otherId: number; title: string; frame: number | null; time: number | null; createdAt: number; seen: boolean }

const hrefOf = (item: Reply | Fixed) => ('pair' in item
    ? `/clips/${item.clipId}?compare=1&with=${item.otherId}${item.time === null ? '' : `&at=${item.time}`}`
    : `/clips/${item.clipId}#comment-${item.id}`);

/** Réponses, mentions et signalements corrigés. Les afficher les marque comme lus. */
export function Notifications() {
    const [items, setItems] = useState<(Reply | Fixed)[] | null>(null);

    useEffect(() => {
        api<{ notifications: Reply[]; fixed: Fixed[] }>('notifications').then(({ notifications, fixed }) => {
            const all = [...notifications, ...fixed].sort((x, y) => y.createdAt - x.createdAt);
            setItems(all);
            if (all.some(item => !item.seen)) void markSeen('notifications');
        }, () => undefined);
    }, []);

    if (!items) return null;
    return (
        <section className="rounded-2xl border border-border bg-card p-6 md:p-7">
            <h2 className="text-lg font-bold text-foreground">Notifications</h2>
            {items.length === 0 && <p className="mt-3 text-sm text-muted-foreground">Nothing yet. You will see it here when someone replies to you or writes @ followed by your name.</p>}
            <ul className="-mx-3 mt-3">
                {items.map(item => (
                    <li key={'pair' in item ? item.pair : item.id}>
                        <Link href={hrefOf(item)} prefetch={false} className="flex items-start gap-3 rounded-xl p-3 transition-colors hover:bg-white/[0.05]">
                            {'pair' in item
                                ? <img src={`/api/proxy/preview/${item.pair.split('-')[0]}.jpg`} alt="" width={300} height={169} loading="lazy" className="aspect-video w-24 shrink-0 rounded-lg bg-white/5 object-cover" />
                                : <Avatar avatar={item.avatar} name={item.name} />}
                            <span className="min-w-0 flex-1">
                                <strong className="block text-sm text-foreground">{'pair' in item ? item.title || 'Your report' : item.name}</strong>
                                <span className="line-clamp-2 text-sm text-muted-foreground break-words">
                                    {'pair' in item ? `Hey, ${item.frame ? `frame ${item.frame}` : 'the sync'} you told me about is fixed now, thanks for letting me know!` : <CommentBody text={item.body} />}
                                </span>
                            </span>
                            {!item.seen && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-rose-500"><span className="sr-only">New</span></span>}
                        </Link>
                    </li>
                ))}
            </ul>
        </section>
    );
}
