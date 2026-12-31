import type { Metadata } from 'next';
import { Suspense } from 'react';
import { CONTAINER } from '@/components/card-grid';
import { ProfilePanel } from '@/components/profile-panel';

export const metadata: Metadata = {
    title: 'Profile',
    description: 'Your favorites, likes and clips on Sakugaa.',
    robots: { index: false, follow: true },
};

export default function ProfilePage() {
    return (
        <main className="min-h-screen bg-background text-foreground">
            <div className={`${CONTAINER} pt-28 md:pt-32 pb-20`}><Suspense><ProfilePanel /></Suspense></div>
        </main>
    );
}
