"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { PendingLabel } from "@/components/link-pending";
import { prettyTag } from "@/lib/pretty-tag";
import { betterSearch, loadTagIndex, nearNames, searchQuery } from "@/lib/tag-index";
import { track, trackSearch } from "@/lib/track";

/**
 * Recherche sans résultat. Une adresse écrite à la main ou un vieux lien (« ?search=attack_on_titan »)
 * ne passe pas par la barre de recherche : on essaie de la comprendre, sinon on la signale aux statistiques
 * et on propose les noms qui contiennent ce mot, ou à défaut ce qui est populaire.
 */
export function EmptySearch({ query, popular }: { query: string; popular: string[] }) {
    const router = useRouter();
    const [near, setNear] = useState<{ query: string; tags: string[] } | null>(null);
    useEffect(() => {
        if (!query) return;
        let left = false;
        void loadTagIndex(query).then(index => {
            if (left) return;
            const found = betterSearch(index, query);
            if (found) {
                trackSearch(query, found.tags);
                router.replace(`/animations?${searchQuery('search', found)}`);
                return;
            }
            setNear({ query, tags: nearNames(index, query) });
            track('empty', query);
        });
        return () => { left = true; };
    }, [query, router]);

    const known = near?.query === query ? near.tags : [];
    const shown = known.length ? known : popular;
    if (!shown.length) return null;
    return (
        <div className="mb-8">
            <p className="mb-4 text-sm text-muted-foreground">{known.length ? 'Maybe one of these' : 'Popular this week'}</p>
            <div className="flex flex-wrap justify-center gap-2.5">
                {shown.map(tag => (
                    <Link key={tag} href={`/animations?${new URLSearchParams({ search: tag })}`} prefetch={false} className="btn-smooth text-sm px-4 py-2 rounded-full font-medium border bg-card text-foreground border-border hover:border-white/30">
                        <PendingLabel>{prettyTag(tag)}</PendingLabel>
                    </Link>
                ))}
            </div>
        </div>
    );
}
