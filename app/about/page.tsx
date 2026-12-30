import type { Metadata } from "next";
import Link from "next/link";
import { ContactForm } from "@/components/contact-form";
import { KOFI, KofiCard } from "@/components/kofi";

export const metadata: Metadata = {
    title: "About",
    description: "Sakugaa is a site for watching anime animation clips from Sakugabooru, frame by frame and next to their original drawings.",
};

const LINKS = [
    { label: "Portfolio", href: "https://foufouadi.dev/" },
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
                        <h1 className="text-4xl sm:text-5xl xl:text-6xl font-bold tracking-tight leading-[1.05] text-balance">Hi, I&apos;m Foued, a student from Lyon</h1>
                        <div className="mt-7 max-w-md space-y-4 text-lg leading-relaxed">
                            <p>I love animation and sakuga, so I made this site. I build it alone and keep adding new tools to it</p>
                            <p>
                                If you enjoy using it, you can <a href={KOFI} target="_blank" rel="noopener noreferrer" className={link}>leave me a tip</a> to
                                say thanks for the work. Even without that, thanks for using it!
                            </p>
                        </div>
                        <p className="mt-6 max-w-md text-sm text-muted-foreground leading-relaxed">
                            The clips and their tags all come from <a href="https://www.sakugabooru.com" target="_blank" rel="noopener noreferrer" className={link}>Sakugabooru</a>,
                            where people upload and credit them. I&apos;m not affiliated with them
                        </p>
                        <div className="mt-8 flex flex-wrap items-center gap-2">
                            <span className="mr-3 text-lg font-semibold">Foued Attar</span>
                            {LINKS.map(({ label, href }) => (
                                <a key={label} href={href} target="_blank" rel="noopener noreferrer" className="btn-smooth inline-flex h-11 items-center rounded-full border border-border bg-surface-muted px-5 text-sm font-medium hover:border-white/35">{label}</a>
                            ))}
                        </div>
                    </div>
                    <section aria-labelledby="feedback">
                        <h2 id="feedback" className="text-2xl font-bold tracking-tight">What do you think of the site?</h2>
                        <p className="mt-2 mb-6 text-muted-foreground">Good or bad, I read everything</p>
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
