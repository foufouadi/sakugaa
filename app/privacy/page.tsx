import type { Metadata } from "next";
import Link from "next/link";
import { CountingSwitch } from "@/components/counting-switch";
import { LegalPage, LegalSection, legalLink } from "@/components/legal-page";

export const metadata: Metadata = {
    title: "Privacy Policy",
    description: "What Sakugaa keeps about your visit, why, and how to say no.",
    alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
    return (
        <LegalPage title="Privacy" updated="January 1, 2027">
            <LegalSection title="When you visit the site">
                <p>
                    I make Sakugaa on my own, and I&apos;d like to know if it works well for the people who use it. So the site
                    counts which pages and clips are opened, what people search for, how long they stay, how many clips they scroll through in
                    For you, and whether they compare, like, save, share or download something. It also notes when an error shows up, because that&apos;s usually how I find
                    out that something is broken.
                </p>
                <p>
                    Along with that, it keeps the country and city a visit comes from, the internet provider, the browser and its
                    language, the type of device, and the site that sent you here if there was one. To avoid counting you twice,
                    the site uses a temporary code based on your connection and browser. It changes every day, so I can&apos;t tell if
                    you came back, and I never know who you are. A similar code, deleted the next day, makes sure a single
                    connection can&apos;t use up all the space and images the site has for the day.
                </p>
                <p>
                    I only look at the totals, to see what people enjoy and what makes them leave. The details are deleted after
                    30 days and the general numbers after three months. The <a href="https://github.com/foufouadi/sakugaa" target="_blank" rel="noopener noreferrer" className={legalLink}>code is
                    public</a> if you want to see how it works.
                </p>
                <p>
                    If you&apos;d rather not be counted, you can turn it off here and nothing changes for you on the site. It will only keep
                    the technical record of each request, which I need to spot errors and robots.
                </p>
                <CountingSwitch />
            </LegalSection>

            <LegalSection title="When you compare two versions">
                <p>
                    Your browser works out on its own how a clip lines up with its drawings. The result is then saved, so the next
                    person doesn&apos;t have to wait for it. To count how many people opened a comparison, and to count each connection
                    once when you tell me whether it is right, the site keeps a temporary code based on your connection. These codes
                    are deleted after 30 days at most, and I can&apos;t tell who you are from them.
                </p>
                <p>
                    If you fix it yourself, nothing is sent until you press the button. Your version is then shown to the next
                    people who open that comparison, without your name, and it stays for everyone once two of them say it
                    is right.
                </p>
                <p>
                    If you&apos;re signed in when you say it&apos;s off or fix it, the frame you were on is kept with your account for 30 days at most, only so
                    you can be told once it&apos;s fixed.
                </p>
            </LegalSection>

            <LegalSection title="Cookies">
                <p>
                    If you sign in, Sakugaa uses a cookie to remember that it&apos;s you for up to 30 days. Cloudflare, the company
                    that hosts the site, also adds one of its own to tell real people from robots, because some of them try to copy
                    everything.
                </p>
                <p>
                    If your visit looks like it comes from a robot, Cloudflare may ask you to pass a quick check first. It then
                    remembers it for a day, so you don&apos;t have to do it again on every page. To ask less often, the site also
                    leaves a small cookie for 30 days that only says the page opened in a real browser. It&apos;s the same for
                    everyone, so it can&apos;t tell who you are. It also spares you a short wait when too many pages are being
                    opened at once.
                </p>
            </LegalSection>

            <LegalSection title="If you create an account">
                <p>
                    You don&apos;t need an account to watch clips, and without one your favorites, your collections and the list of your likes simply stay in your browser.
                    The clips you watched recently are kept in a list too. It never leaves your browser, and you can clear it whenever you want. For you uses that list, your favorites, your likes and the clips you skip to pick what comes next, and that happens in your browser too.
                    If you import your favorites from Sakugabooru, the username you type is sent there to read them, and only your
                    browser remembers it.
                    If you do want one, you have to be at least 15. You sign in with Google, and the only thing
                    the site receives from them is an identifier, so it can recognize you next time.
                </p>
                <p>
                    Your account then holds the name and picture you chose, your favorites, your collections, the list of clips you like, your comments, the clips you posted, the tags you suggested, the replies you
                    got and any comment you reported. Other visitors can see your name, your picture and your comments, but not the
                    rest. If you make a collection, your favorites or your likes public, anyone can see them on your page, until you make them private again.
                </p>
                <p>
                    If you post a clip, your browser first removes its sound and the details hidden in the file, such as the place, the
                    date or the name of your phone. Only you and I can see it until it is published, then everyone can, with your name next to it.
                    A refused video is deleted right away, and the answer stays on your account page for 30 days.
                </p>
                <p>
                    When you like a clip, the like is counted with your account. Without one, it is kept with a
                    code made from your internet address, only so the same person can&apos;t like a clip twice. The address
                    itself is not kept, and nobody can see who liked what, unless you make your own likes public.
                </p>
                <p>
                    You can suggest a tag for a clip, or who animated a part of it, without an account. If you are signed in, I can see your name next to it, and nobody else can. If it is accepted, it stays on
                    the clip even if you delete your account, but without any link to you.
                </p>
                <p>
                    You can delete a comment or a clip whenever you like, or delete your whole account from
                    the <Link href="/account" className={legalLink}>account page</Link>. It disappears from the site right away, although a
                    backup copy can exist for up to 30 more days.
                </p>
            </LegalSection>

            <LegalSection title="If you write to me">
                <p>
                    Messages from the site arrive in my mailbox. You only leave your email if you want a reply, I use it to
                    answer you and I don&apos;t keep it longer than I need to. You can also
                    open an <a href="https://github.com/foufouadi/sakugaa/issues" target="_blank" rel="noopener noreferrer" className={legalLink}>issue on GitHub</a>, but
                    everyone can read those.
                </p>
            </LegalSection>

            <LegalSection title="Who else is involved">
                <p>
                    The site runs on Cloudflare, which also stores its data and the clips posted by visitors. All the other videos come
                    directly from Sakugabooru, so your browser connects to their servers when you play one. Google takes care of the sign-in and of my
                    mailbox. Some of these companies may handle data outside Europe, for example in the United States.
                </p>
                <p>There are no ads on Sakugaa, and nothing is sold.</p>
            </LegalSection>

            <LegalSection title="Your rights">
                <p>
                    You can ask me what the site knows about you, have it corrected or deleted, or ask me to stop using it.
                    The <Link href="/contact" className={legalLink}>contact page</Link> is the easiest way to do that. If my answer doesn&apos;t
                    satisfy you, you can take it to the data protection authority of your country, which in France is
                    the <a href="https://www.cnil.fr/en" target="_blank" rel="noopener noreferrer" className={legalLink}>CNIL</a>.
                </p>
                <p>
                    Since the law asks me to spell it out, the person responsible for this data is me, Foued Attar. Accounts are
                    based on the service you asked for, and the rest on my legitimate interest in
                    running and improving the site.
                </p>
            </LegalSection>
        </LegalPage>
    );
}
