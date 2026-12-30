# Sakugaa

Watch anime animation clips frame by frame, next to their original drawings.

**[sakugaa.com](https://sakugaa.com)**

| Sakugabooru | Sakugaa |
|-------------|---------|
| ![Sakugabooru](./docs/sakugabooru.png) | ![Sakugaa](./docs/sakugaa.webp) |

## What it is

[Sakugabooru](https://www.sakugabooru.com) is the community archive of *sakuga* (作画), the standout cuts of anime, with each clip credited to its animators. Sakugaa shows the same clips in a player made to study them. All clips, tags and credits come from Sakugabooru's public API. Sakugaa is not affiliated with Sakugabooru.

## Features

The player lets you go through a cut frame by frame, slow it down, loop it, and share a link to an exact frame. When the key animation of a cut is on Sakugabooru too, both videos play side by side, in sync, so you can see the drawings turn into the final shot.

Each anime and each animator has its own page with all their clips, and the Anime and Animators pages show what was popular this week or this month. The search tells you whether a suggestion is an anime, an animator or a tag, with its number of clips. You can exclude a tag, or keep only the drawings.

You can save clips to your favorites. With a Google account, they follow you on every device, and you can comment on clips.

## Stack

Next.js 16, React 19, TypeScript and Tailwind CSS, running on Cloudflare Workers through [OpenNext](https://opennext.js.org/cloudflare), with D1 for accounts, favorites and comments.

## Tests

```bash
npm install
npm test
```

`npm test` checks types, code style, server rules and searches, then builds the site and opens it in a real browser, at computer and phone sizes. It takes a few minutes and runs on your machine only, with made-up videos and a fake Sakugabooru. It needs Node 22.13 or later, and Chrome or Edge.

- `npm run test:quick`: everything except the browser.
- `npm run test:search`: searches only. It compares thousands of searches with the saved answers. If a change is intended, `npm run test:search -- --accept` saves the new ones.
- `npm test -- --only=compar`: browser tests with this word in their name.

## License

The code is open source under the [AGPL-3.0](./LICENSE): you can reuse it, and if you run a modified version as a site, you share its code too. The clips are not covered by it.

## Credits

The clips belong to their studios and rights holders, and their credits to the Sakugabooru community.

Made by Foued. Ideas or bugs: open an issue, use the [contact page](https://sakugaa.com/contact), or find me on [TikTok](https://www.tiktok.com/@sakugaa).
