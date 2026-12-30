import type { Metadata } from "next";
import Link from "next/link";
import { ContactForm } from "@/components/contact-form";
import { KofiCard } from "@/components/kofi";

export const metadata: Metadata = {
    title: "About",
    description: "Sakugaa is a site for watching anime animation clips from Sakugabooru, frame by frame and next to their original drawings.",
};

const LINKS = [
    { label: "TikTok", href: "https://www.tiktok.com/@sakugaa" },
    { label: "GitHub", href: "https://github.com/foufouadi/sakugaa" },
];

const link = "text-foreground underline decoration-white/30 underline-offset-4 hover:decoration-white";

export default function AboutPage() {
    return (
        <main className="min-h-screen bg-background text-foreground pt-32 md:pt-40 pb-20 px-5 md:px-10">
            <div className="mx-auto max-w-6xl">
                <div className="grid gap-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-20">
                    <div>
                        <h1 className="text-4xl sm:text-5xl xl:text-6xl font-bold tracking-tight leading-[1.05] text-balance">I made Sakugaa to watch sakuga more easily</h1>
                        <p className="mt-7 max-w-md text-lg text-muted-foreground leading-relaxed">
                            The clips and their tags all come from <a href="https://www.sakugabooru.com" target="_blank" rel="noopener noreferrer" className={link}>Sakugabooru</a>,
                            where people upload and credit them. I&apos;m not affiliated with them, I just show the same clips differently
                        </p>
                        <div className="mt-8 flex flex-wrap items-center gap-2">
                            <span className="mr-3 text-lg font-semibold">Foued</span>
                            {LINKS.map(({ label, href }) => (
                                <a key={label} href={href} target="_blank" rel="noopener noreferrer" className="btn-smooth inline-flex h-11 items-center rounded-full border border-border bg-surface-muted px-5 text-sm font-medium hover:border-white/35">{label}</a>
                            ))}
                        </div>
                    </div>
                    <section aria-labelledby="feedback">
                        <h2 id="feedback" className="text-2xl font-bold tracking-tight">What do you think of the site?</h2>
                        <p className="mt-2 mb-6 text-muted-foreground">It&apos;s just me working on it and I read everything</p>
                        <ContactForm />
                    </section>
                </div>

                <KofiCard />

                <p className="mt-10 text-sm text-muted-foreground">
                    The clips belong to their studios and rights holders. <Link href="/legal" prefetch={false} className={link}>Legal notice</Link>
                </p>
            </div>
        </main>
    );
}
