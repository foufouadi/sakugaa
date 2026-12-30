import type { Metadata } from "next";
import Link from "next/link";
import { ContactForm } from "@/components/contact-form";
import { Cup, KOFI } from "@/components/kofi";
import { LinkRows, type LinkRow } from "@/components/link-rows";

export const metadata: Metadata = {
    title: "About",
    description: "Sakugaa is a site for watching anime animation clips from Sakugabooru, frame by frame and next to their original drawings.",
};

const LINKS: LinkRow[] = [
    { label: "Buy me a coffee", detail: "€5 is a month of server", href: KOFI, icon: <Cup className="-mt-1 h-7 w-7 shrink-0" /> },
    { label: "Portfolio", detail: "foufouadi.dev", href: "https://foufouadi.dev/" },
    { label: "TikTok", detail: "@sakugaa", href: "https://www.tiktok.com/@sakugaa" },
    { label: "GitHub", detail: "The code of the site", href: "https://github.com/foufouadi/sakugaa" },
];

const link = "text-foreground underline decoration-white/30 underline-offset-4 hover:decoration-white";

export default function AboutPage() {
    return (
        <main className="min-h-screen bg-background text-foreground pt-32 md:pt-40 pb-20 px-5 md:px-10">
            <div className="mx-auto max-w-6xl">
                <div className="grid items-start gap-14 lg:grid-rows-[auto_1fr] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-x-20 lg:gap-y-9">
                    <div>
                        <h1 className="text-4xl sm:text-5xl xl:text-6xl font-bold tracking-tight leading-[1.05] text-balance">Hi, I&apos;m Foued Attar</h1>
                        <div className="mt-7 max-w-md space-y-4 text-lg leading-relaxed">
                            <p>
                                I&apos;m a French dev, still a student, and I live in Lyon. I love animation and sakuga, so I ended up
                                making a site for it
                            </p>
                            <p>
                                It&apos;s a little side project that I build alone, and I keep adding new tools to it. It&apos;s all open
                                source, the code is <a href="https://github.com/foufouadi/sakugaa" target="_blank" rel="noopener noreferrer" className={link}>on GitHub</a> if
                                you&apos;re curious. I hope you like it
                            </p>
                            <p>
                                If you enjoy using it, you can <a href={KOFI} target="_blank" rel="noopener noreferrer" className={link}>leave me a tip</a> to
                                say thanks for the work. Even without that, thanks for using it!
                            </p>
                        </div>
                        <p className="mt-6 max-w-md text-sm text-muted-foreground leading-relaxed">
                            The clips and their tags all come from <a href="https://www.sakugabooru.com" target="_blank" rel="noopener noreferrer" className={link}>Sakugabooru</a>,
                            where people upload and credit them. I&apos;m not affiliated with them
                        </p>
                    </div>
                    <div className="lg:col-start-2 lg:row-start-1 lg:row-span-2"><ContactForm /></div>
                    <div className="lg:max-w-md"><LinkRows rows={LINKS} /></div>
                </div>

                <p className="mt-16 text-sm text-muted-foreground">
                    The clips belong to their studios and rights holders. <Link href="/legal" prefetch={false} className={link}>Legal notice</Link>
                </p>
            </div>
        </main>
    );
}
