import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, LegalSection, legalLink } from "@/components/legal-page";

export const metadata: Metadata = {
    title: "Legal Notice",
    description: "Publisher, hosting and copyright information for Sakugaa.",
    alternates: { canonical: "/legal" },
};

export default function LegalNoticePage() {
    return (
        <LegalPage title="Legal Notice" updated="December 28, 2026">
            <LegalSection title="Publisher">
                <p>
                    Sakugaa is an independent, non-commercial personal project published by Foued Attar, who is also its
                    publication director (personal contact details are filed with the host in accordance with French LCEN
                    Article 6-III-2). You can reach us through the{" "}
                    <Link href="/contact" className={legalLink}>contact form</Link>.
                </p>
                <p>
                    Tips on Ko-fi are optional, just a way to say thanks for the work. They don&apos;t give access to anything more on
                    the site.
                </p>
            </LegalSection>

            <LegalSection title="Hosting">
                <p>
                    Cloudflare, Inc., 101 Townsend Street, San Francisco, CA 94107, United States. Phone:{" "}
                    <a href="tel:+16503198930" className={legalLink}>+1 (650) 319-8930</a>,{" "}
                    <a href="https://www.cloudflare.com" target="_blank" rel="noopener noreferrer" className={legalLink}>cloudflare.com</a>
                </p>
            </LegalSection>

            <LegalSection title="Content and copyright">
                <p>
                    Clips, images and tags come from the public API of{" "}
                    <a href="https://www.sakugabooru.com" target="_blank" rel="noopener noreferrer" className={legalLink}>Sakugabooru</a>,
                    which hosts the videos, except for the clips posted by visitors, which are stored here. Sakugaa is not affiliated
                    with Sakugabooru. Anime excerpts remain the property of their respective owners and are shown to highlight the work of animators.
                </p>
            </LegalSection>

            <LegalSection title="Comments" id="comments">
                <p>
                    You are responsible for what you write and for your name and picture. Comments must be about the clip and respect other people:
                    no insults, hate, harassment, personal information, spam, sexual content or anything illegal. The same rules apply to names and pictures.
                </p>
                <p>
                    Anyone can report a comment with its Report button or through the{" "}
                    <Link href="/contact" className={legalLink}>contact form</Link>. Reports are reviewed by a person. We may
                    remove a comment or picture, or block an account that breaks these rules. If you think we made a mistake, write to
                    us and we will look at it again.
                </p>
            </LegalSection>

            <LegalSection title="Clips posted by visitors" id="posts">
                <p>
                    A clip must show one short animated cut, 30 seconds at most, and say which anime it comes from. No whole scenes, episodes or films, no
                    private videos, nothing sexual, hateful or illegal. You are responsible for what you post: only send a clip you
                    are allowed to share.
                </p>
                <p>
                    A person checks each clip before anyone else can see it. It may be refused, corrected or removed later, and you
                    are told why. You can remove your own clips at any time from your{" "}
                    <Link href="/account" className={legalLink}>account page</Link>. If a clip should not be there, tell us through
                    the <Link href="/contact" className={legalLink}>contact form</Link> with its link.
                </p>
            </LegalSection>

            <LegalSection title="Removal requests">
                <p>
                    If you own the rights to a clip and want it removed from Sakugaa, send us its link and proof of
                    ownership through the <Link href="/contact" className={legalLink}>contact form</Link>. If the file comes from Sakugabooru, you
                    also need to contact them to remove the original.
                </p>
            </LegalSection>
        </LegalPage>
    );
}
