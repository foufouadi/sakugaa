import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AccountPanel } from '@/components/account-panel';

export const metadata: Metadata = {
    title: 'Account',
    description: 'Sign in to Sakugaa.',
    robots: { index: false, follow: true },
};

export default function AccountPage() {
    return (
        <main className="min-h-screen bg-background text-foreground">
            <div className="max-w-2xl mx-auto pt-32 pb-20 px-5">
                <Suspense><AccountPanel /></Suspense>
            </div>
        </main>
    );
}
