import type { Metadata } from "next";
import { ContactForm } from "@/components/contact-form";

export const metadata: Metadata = {
    title: "Contact",
    description: "Share an idea or what you think of the site, report a problem or request the removal of a clip.",
    alternates: { canonical: "/contact" },
};

export default function ContactPage() {
    return (
        <main className="min-h-screen bg-background text-foreground pt-32 md:pt-40 pb-24 px-5 md:px-10">
            <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-20">
                <div>
                    <h1 className="text-5xl md:text-6xl font-bold tracking-tight leading-[1.05]">Write to me</h1>
                    <p className="mt-6 max-w-md text-lg text-muted-foreground leading-relaxed">
                        It&apos;s just me working on the site and I read everything. No name or email needed, unless you want a reply
                    </p>
                    <p className="mt-6 max-w-md text-muted-foreground leading-relaxed">
                        You can also open an <a href="https://github.com/foufouadi/sakugaa/issues" target="_blank" rel="noopener noreferrer" className="text-foreground underline decoration-white/30 underline-offset-4 hover:decoration-white">issue on GitHub</a>, everyone can read those
                    </p>
                </div>
                <ContactForm />
            </div>
        </main>
    );
}
