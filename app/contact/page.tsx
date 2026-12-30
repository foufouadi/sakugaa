import type { Metadata } from "next";
import { ContactForm } from "@/components/contact-form";
import { LinkRows } from "@/components/link-rows";

export const metadata: Metadata = {
    title: "Contact",
    description: "Share an idea or what you think of the site, report a problem or request the removal of a clip.",
    alternates: { canonical: "/contact" },
};

const LINKS = [
    { label: "GitHub", detail: "Everyone can read those", href: "https://github.com/foufouadi/sakugaa/issues" },
    { label: "TikTok", detail: "@sakugaa", href: "https://www.tiktok.com/@sakugaa" },
];

export default function ContactPage() {
    return (
        <main className="min-h-screen bg-background text-foreground pt-32 md:pt-40 pb-24 px-5 md:px-10">
            <div className="mx-auto grid max-w-6xl items-start gap-10 lg:grid-rows-[auto_1fr] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-x-20 lg:gap-y-9">
                <div>
                    <h1 className="text-5xl md:text-6xl font-bold tracking-tight leading-[1.05]">Write to me</h1>
                    <p className="mt-6 max-w-md text-lg text-muted-foreground leading-relaxed">
                        It&apos;s just me working on the site and I read everything. No name or email needed, unless you want a reply
                    </p>
                </div>
                <div className="lg:col-start-2 lg:row-start-1 lg:row-span-2"><ContactForm /></div>
                <div className="lg:max-w-md"><LinkRows rows={LINKS} /></div>
            </div>
        </main>
    );
}
