import type { Metadata } from 'next';
import { ClipFeed } from '@/components/clip-feed';

export const metadata: Metadata = {
    title: 'For you',
    description: 'Sakuga clips one after another, picked from what you like',
    alternates: { canonical: '/for-you' },
};

export default function ForYouPage() {
    return (
        <main>
            <h1 className="sr-only">For you</h1>
            <ClipFeed />
        </main>
    );
}
