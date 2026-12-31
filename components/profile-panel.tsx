"use client";

import { Bell, Eye, Settings, UserRound } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, type MouseEvent } from "react";
import { Avatar } from "@/components/avatar";
import { FavoritesList, LikesList, MyCollection } from "@/components/favorites-list";
import { Modal } from "@/components/modal";
import { MyPosts } from "@/components/my-posts";
import { Notifications } from "@/components/notifications";
import { quiet, quietIcon } from "@/components/visibility";
import { WatchedList } from "@/components/watched";
import { useAccount, type Account } from "@/lib/account";
import { COLLECTION_ID, profileHref } from "@/lib/collection-rules";

const VIEWS = [
    { view: 'favorites', label: 'Favorites', href: '/profile' },
    { view: 'likes', label: 'Likes', href: '/profile?view=likes' },
    { view: 'posts', label: 'Posts', href: '/profile?view=posts' },
    { view: 'watched', label: 'Watched', href: '/profile?view=watched' },
] as const;

const Dot = () => <span aria-hidden="true" className="absolute -top-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-background bg-rose-500" />;

/** La photo, le nom et les réglages. Sans compte, de quoi en ouvrir un, sans rien bloquer en dessous. */
function Top({ account }: { account: Account | null | undefined }) {
    const [reading, setReading] = useState(false);
    const news = account ? account.unread - account.answers : 0;
    return (
        <div className="mb-9 flex min-h-20 flex-wrap items-center gap-x-5 gap-y-5 md:min-h-24 md:gap-x-7">
            {account
                ? <Avatar avatar={account.avatar} name={account.name} className="h-20 w-20 text-3xl md:h-24 md:w-24 md:text-4xl" />
                : <span className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-surface-muted text-muted-foreground md:h-24 md:w-24"><UserRound size={34} aria-hidden="true" /></span>}
            <div className="min-w-0 flex-1">
                <h1 className="truncate text-3xl md:text-5xl font-bold tracking-tight">{account?.name ?? 'Your profile'}</h1>
                {account === null && <p className="mt-1.5 text-sm md:text-base text-muted-foreground">Saved in this browser. Sign in to find it on all your devices</p>}
                {account && !account.name && <Link href="/account?next=/profile" prefetch={false} className="mt-1.5 inline-block text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground">Choose a name</Link>}
            </div>
            {account === null && <Link href="/account" prefetch={false} className="btn-smooth inline-flex h-11 items-center justify-center rounded-full bg-foreground px-6 text-sm font-semibold text-background hover:bg-white max-sm:w-full">Sign in</Link>}
            {account && (
                <div className="flex gap-2 max-sm:w-full">
                    {account.name && <Link href={profileHref(account.name)} prefetch={false} className={quiet}><Eye size={16} aria-hidden="true" /> View as others</Link>}
                    {account.name && <button type="button" onClick={() => setReading(true)} aria-label={news ? `Notifications, ${news} new` : 'Notifications'} title="Notifications" className={`${quietIcon} relative`}><Bell size={17} aria-hidden="true" />{news > 0 && <Dot />}</button>}
                    <Link href="/account" prefetch={false} aria-label="Settings" title="Settings" className={quietIcon}><Settings size={17} aria-hidden="true" /></Link>
                </div>
            )}
            {reading && <Modal title="Notifications" onClose={() => setReading(false)}><Notifications /></Modal>}
        </div>
    );
}

/** Tout ce qui est à soi, avec ou sans compte. */
export function ProfilePanel() {
    const account = useAccount();
    const params = useSearchParams();
    const collection = params.get('collection');
    if (collection && COLLECTION_ID.test(collection)) return <MyCollection key={collection} id={collection} />;
    const view = VIEWS.find(one => one.view === params.get('view'))?.view ?? 'favorites';
    /** Tout est déjà dans la page : on change d'onglet sans rien redemander au site. */
    const open = (event: MouseEvent, href: string) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        window.history.replaceState(null, '', href);
    };
    return (
        <>
            <Top account={account} />
            <nav aria-label="Profile" className="mb-9 flex gap-2 border-b border-border max-sm:justify-between sm:gap-8">
                {VIEWS.map(one => (
                    <a key={one.view} href={one.href} aria-current={view === one.view ? 'page' : undefined} onClick={event => open(event, one.href)} className="relative -mb-px border-b-2 border-transparent pb-3 font-semibold text-muted-foreground transition-colors duration-200 hover:text-foreground aria-[current]:border-white aria-[current]:text-foreground">
                        {one.label}
                        {one.view === 'posts' && Boolean(account?.answers) && <span className="absolute -top-0.5 -right-2.5 h-2 w-2 rounded-full bg-rose-500"><span className="sr-only">New</span></span>}
                    </a>
                ))}
            </nav>
            {view === 'favorites' && <FavoritesList />}
            {view === 'likes' && <LikesList />}
            {view === 'posts' && <MyPosts account={account} />}
            {view === 'watched' && <WatchedList />}
        </>
    );
}
