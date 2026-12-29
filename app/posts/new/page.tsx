import type { Metadata } from 'next';
import { PostForm } from '@/components/post-form';
import { getPosting } from '@/lib/posted-clips';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
    title: 'Post a clip',
    description: 'Share an animated cut on Sakugaa.',
    robots: { index: false, follow: true },
};

export default function NewPostPage() {
    return (
        <main className="min-h-screen bg-background text-foreground pt-32 pb-24 px-5 md:px-10">
            <div className="max-w-2xl mx-auto">
                <h1 className="text-4xl md:text-5xl font-bold tracking-tight">Post a clip</h1>
                <p className="mt-4 text-muted-foreground leading-relaxed">Share an animated cut you love. Each clip is checked by hand, then joins all the others on the site. You get the answer on your account page.</p>
                <PostForm open={getPosting().open} />
            </div>
        </main>
    );
}
