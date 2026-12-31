# Sakugaa

Watch anime animation clips frame by frame, next to their original drawings.

**[sakugaa.com](https://sakugaa.com)**

![A cut from Mob Psycho 100 by Yutaka Nakamura on the left, its layout drawing on the right, playing in sync](./docs/comparator.webp)

## What it is

[Sakugabooru](https://www.sakugabooru.com) is the community archive of *sakuga* (作画), the standout cuts of anime, with each clip credited to its animators. Sakugaa shows the same clips in a player made to study them. The clips and their credits come from Sakugabooru's public API. Sakugaa is not affiliated with Sakugabooru.

## What you can do

**Go through a cut.** Move one frame at a time, slow it down, loop a part, or share a link to an exact frame.

**See the drawings turn into the final shot.** When the drawings of a cut are on Sakugabooru too, both videos play side by side. Your browser finds which drawing goes with which frame. It gets it wrong sometimes, so you can line them up yourself, and the next visitors see your fix.

**Find clips.** Search by anime, animator, character or tag, even with a typo. You can also browse by studio, or keep only the cuts that have their drawings.

**Add to it.** Anyone can suggest a tag. With a Google account, you can also comment and post clips, and your favorites follow you on every device.

## Run it on your computer

You need Node 22.13 or later.

```bash
git clone https://github.com/foufouadi/sakugaa.git
cd sakugaa
npm install
npm run dev
```

Then open [localhost:3000](http://localhost:3000). The clips come straight from Sakugabooru, so there is nothing to set up. Without a Cloudflare account you will see an error about a remote proxy, and the pages still work. Accounts, comments and shared fixes only run on Cloudflare.

It's built with Next.js, React, TypeScript and Tailwind CSS, and runs on Cloudflare Workers with a D1 database.

Before sending a change, run `npm run test:quick`. The full `npm test` also opens the site in Chrome or Edge, and takes a few minutes.

## License

The code is open source under the [AGPL-3.0](./LICENSE): you can reuse it, and if you run a modified version as a site, you share its code too. The clips are not covered by it.

## Credits

The clips belong to their studios and rights holders, and their credits to the Sakugabooru community.

Made by Foued. If you have an idea or find a bug, open an issue, use the [contact page](https://sakugaa.com/contact), or find me on [TikTok](https://www.tiktok.com/@sakugaa).
