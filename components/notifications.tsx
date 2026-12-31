"use client";

import { Check } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/avatar";
import { CommentBody } from "@/components/comments";
import { api, markSeen } from "@/lib/account";

interface Reply { id: number; clipId: number; body: string; createdAt: number; name: string; avatar: string | null; seen: boolean }
/** Calage signalé par cette personne, et corrigé depuis. */
interface Fixed { clipId: number; otherId: number; createdAt: number; seen: boolean }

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
                {items.map(item => {
                    const isFixed = 'otherId' in item;
                    return (
                        <li key={isFixed ? `${item.clipId}-${item.otherId}` : item.id}>
                            <Link href={isFixed ? `/clips/${item.clipId}?compare=1&with=${item.otherId}` : `/clips/${item.clipId}#comment-${item.id}`} prefetch={false} className="flex items-start gap-3 rounded-xl p-3 transition-colors hover:bg-white/[0.05]">
                                {isFixed ? <span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/10 text-foreground"><Check size={18} /></span> : <Avatar avatar={item.avatar} name={item.name} />}
                                <span className="min-w-0 flex-1">
                                    <strong className="block text-sm text-foreground">{isFixed ? 'The sync you told me about is fixed' : item.name}</strong>
                                    <span className="line-clamp-2 text-sm text-muted-foreground break-words">{isFixed ? 'Thanks for the heads up, go have a look' : <CommentBody text={item.body} />}</span>
                                </span>
                                {!item.seen && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-rose-500"><span className="sr-only">New</span></span>}
                            </Link>
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}
