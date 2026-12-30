import type { Metadata } from "next";
import Link from "next/link";
import { KofiCard } from "@/components/kofi";

export const metadata: Metadata = {
    title: "About",
    description: "Sakugaa is a site for watching anime animation clips from Sakugabooru, frame by frame and next to their original drawings.",
};

const link = "text-foreground underline decoration-white/30 underline-offset-4 hover:decoration-white";

export default function AboutPage() {
    return (
        <main className="min-h-screen bg-background text-foreground">
            <div className="pt-32 pb-20 px-5 md:px-10">
                <div className="max-w-3xl mx-auto">
                    <h1 className="text-4xl md:text-6xl font-bold tracking-tight leading-[1.05]">About</h1>

                    <section aria-labelledby="feedback" className="mt-10 max-w-2xl rounded-2xl border border-border bg-card p-6 sm:flex sm:items-center sm:justify-between sm:gap-8">
                        <div>
                            <h2 id="feedback" className="text-xl font-bold tracking-tight">What do you think of the site?</h2>
                            <p className="mt-2 text-muted-foreground leading-relaxed">
                                Something annoying, something missing, an idea, tell me. It&apos;s just me working on it and I read everything
                            </p>
                        </div>
                        <Link href="/contact" prefetch={false} className="btn-smooth mt-5 inline-flex h-12 shrink-0 items-center rounded-full bg-foreground px-7 text-sm font-semibold text-background hover:bg-white sm:mt-0">Tell me</Link>
                    </section>

                    <div className="mt-12 max-w-2xl space-y-5 text-lg text-muted-foreground leading-relaxed">
                        <p>
                            I made Sakugaa to watch sakuga more easily. The clips and their tags all come
                            from <a href="https://www.sakugabooru.com" target="_blank" rel="noopener noreferrer" className={link}>Sakugabooru</a>,
                            where people upload and credit them. I&apos;m not affiliated with them, I just show the same clips differently.
                        </p>
                        <p>
                            You can also find me on <a href="https://www.tiktok.com/@sakugaa" target="_blank" rel="noopener noreferrer" className={link}>TikTok</a>.
                            The code is on <a href="https://github.com/foufouadi/sakugaa" target="_blank" rel="noopener noreferrer" className={link}>GitHub</a>.
                        </p>
                        <p className="text-base font-semibold text-foreground">Foued</p>
                    </div>

                    <KofiCard />

                    <p className="mt-14 pt-6 border-t border-border max-w-2xl text-sm text-muted-foreground">
                        The clips belong to their studios and rights holders. <Link href="/legal" className={link}>Legal notice</Link>
                    </p>
                </div>
            </div>
        </main>
    );
}
