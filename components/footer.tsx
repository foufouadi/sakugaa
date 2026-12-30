import Link from "next/link";
import { CONTAINER } from "@/components/card-grid";
import { KofiLink } from "@/components/kofi";

export function Footer() {
    return (
        <footer className="mt-12 border-t border-white/[0.06] bg-background py-7">
            <div className={`${CONTAINER} flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-muted-foreground`}>
                <div className="flex items-center gap-2.5">
                    <span className="font-bold text-sm tracking-[-0.03em] text-foreground">sakugaa</span>
                    <span>·</span>
                    <span>© {new Date().getFullYear()} <a href="https://foufouadi.dev/" target="_blank" rel="noopener" className="hover:text-foreground transition-colors">Foued Attar (foufouadi)</a></span>
                </div>
                <nav aria-label="Footer" className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
                    <Link href="/about" prefetch={false} className="hover:text-foreground transition-colors">About</Link>
                    <Link href="/sakuga" prefetch={false} className="hover:text-foreground transition-colors">What is sakuga?</Link>
                    <Link href="/studios" prefetch={false} className="hover:text-foreground transition-colors">Studios</Link>
                    <Link href="/updates" prefetch={false} className="hover:text-foreground transition-colors">Updates</Link>
                    <Link href="/contact" prefetch={false} className="hover:text-foreground transition-colors">Contact</Link>
                    <Link href="/privacy" prefetch={false} className="hover:text-foreground transition-colors">Privacy</Link>
                    <Link href="/legal" prefetch={false} className="hover:text-foreground transition-colors">Legal</Link>
                    <a href="https://www.tiktok.com/@sakugaa" target="_blank" rel="noopener noreferrer" className="hover:text-foreground transition-colors">TikTok</a>
                    <a href="https://x.com/foufouadi_" target="_blank" rel="noopener noreferrer" className="hover:text-foreground transition-colors">Twitter</a>
                    <a href="https://github.com/foufouadi/sakugaa" target="_blank" rel="noopener noreferrer" className="hover:text-foreground transition-colors">GitHub</a>
                    <KofiLink />
                </nav>
            </div>
        </footer>
    );
}
