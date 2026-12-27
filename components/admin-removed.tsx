"use client";

import { useEffect, useState } from "react";
import { button, Card, moment, Nothing } from "@/components/admin-ui";
import { api, errorCode } from "@/lib/account";

interface RemovedClip { id: number; title: string; at: number }

/** Clips retirés du site, à la demande de leur auteur par exemple. */
export function AdminRemoved() {
    const [clips, setClips] = useState<RemovedClip[] | null>(null);
    const [problem, setProblem] = useState('');
    const failed = (error: unknown) => setProblem(errorCode(error));
    useEffect(() => { api<{ clips: RemovedClip[] }>('admin/removed').then(data => setClips(data.clips), failed); }, []);
    const restore = (id: number) => {
        setProblem('');
        api(`admin/removed/${id}`, 'DELETE').then(() => setClips(list => list?.filter(clip => clip.id !== id) ?? null), failed);
    };

    return (
        <Card title="Clips retirés du site" hint="Pour en retirer un, ouvre sa page : le bouton « Remove » n'est visible que par toi. Tout change en deux minutes au plus.">
            {problem && <p role="alert" className="mt-2 text-sm text-rose-400">Ça n&apos;a pas marché ({problem}).</p>}
            {clips?.length === 0 && <Nothing>Aucun clip retiré.</Nothing>}
            <ul className="mt-3 divide-y divide-border text-sm empty:hidden">
                {clips?.map(({ id, title, at }) => (
                    <li key={id} className="flex items-center justify-between gap-3 py-2.5 last:pb-0">
                        <span className="min-w-0">
                            <a href={`https://www.sakugabooru.com/post/show/${id}`} target="_blank" rel="noopener noreferrer" className="text-foreground hover:underline [overflow-wrap:anywhere]">{title}</a>
                            <span className="mt-0.5 block text-xs tabular-nums text-muted-foreground">Clip {id}, retiré le {moment.format(new Date(at * 1000))}</span>
                        </span>
                        <button type="button" onClick={() => restore(id)} className={`${button} shrink-0`}>Remettre</button>
                    </li>
                ))}
            </ul>
        </Card>
    );
}
