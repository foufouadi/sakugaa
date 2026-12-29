import { permanentRedirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

/** Les clips des visiteurs sont maintenant avec tous les autres. */
export default function PostsPage() {
    permanentRedirect('/animations');
}
