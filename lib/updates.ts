/**
 * Nouveautés montrées aux visiteurs (page /updates), de la plus récente à la plus ancienne.
 * Seulement ce qu'ils peuvent voir ou utiliser. Pour en ajouter une : une ligne sous la bonne date.
 */
export interface Update {
    title: string;
    text: string;
    /** Page où l'essayer. */
    link?: { href: string; label: string };
}

export const UPDATES: { date: string; items: Update[] }[] = [
    {
        date: '2027-01-01',
        items: [
            {
                title: 'Just scroll',
                text: 'There\'s a For you page now, clips play one after another and you just swipe. Pick animation, drawings or both, and swipe sideways to go frame by frame or see the drawings. Comments open under the clip while it keeps playing. The more you watch, like and favorite, the closer it gets to what you like',
                link: { href: '/for-you', label: 'Start scrolling' },
            },
            {
                title: 'Likes are hearts now',
                text: 'The heart means you like a clip, and favorites got their own bookmark. In For you, tap twice to like. Everything you saved is still in your favorites',
                link: { href: '/profile', label: 'See your favorites' },
            },
            {
                title: 'One profile for everything',
                text: 'Your favorites, your likes, what you watched and what you posted are all behind the little icon up top now, and it works without an account. You can sort favorites into collections too. Your favorites, likes and collections stay private unless you make them public, then you get a link to send around',
                link: { href: '/profile', label: 'Open your profile' },
            },
            {
                title: 'Go from clip to clip',
                text: 'Open a clip from any list and hit the arrows up top, no more going back every time. And if you lose one you liked, everything you watched is in your profile',
                link: { href: '/animations', label: 'Try it' },
            },
            {
                title: 'Save the frame you\'re on',
                text: 'There\'s a little camera under the video, hit it and you get that exact frame as a picture. Pretty handy if you want to draw it',
                link: { href: '/trending', label: 'Find a good frame' },
            },
        ],
    },
    {
        date: '2026-12-31',
        items: [
            {
                title: 'More than 80 studios are in',
                text: 'Yesterday it was just Ghibli, now you\'ve got MAPPA, Bones, ufotable, Kyoto Animation and a lot more. Hit Studios in Clips and pick yours. Some anime were made by a few studios, so I left those out for now. If you know who did what, hit Add a tag and tell me',
                link: { href: '/studios', label: 'Find your studio' },
            },
        ],
    },
    {
        date: '2026-12-30',
        items: [
            {
                title: 'You can look up a studio now',
                text: 'I started with Ghibli, and the rest is up to you. Hit Add a tag on any clip and pick the studio, the whole season gets it once I\'ve checked. And if a tag looks wrong, just hit Wrong? and I\'ll take a look',
                link: { href: '/animations?search=studio_ghibli', label: 'Watch some Ghibli' },
            },
        ],
    },
    {
        date: '2026-12-29',
        items: [
            {
                title: 'See how a cut was drawn',
                text: 'Some clips now show every step, from the storyboard to what aired. Hit Play all and watch the drawings turn into the final cut. There are 650 of them, just hit All stages in Clips. The Dandadan one is my favorite',
                link: { href: '/animations?search=all_stages&sort=top', label: 'Take a look' },
            },
            {
                title: 'You can post clips now',
                text: 'If there\'s a cut you love and it\'s not on the site yet, you can now add it yourself. I check them all first, so give me a bit of time.',
                link: { href: '/posts/new', label: 'Post a clip' },
            },
            {
                title: 'You can like clips now',
                text: 'There\'s a little heart on every clip, hit it when you like one.',
                link: { href: '/animations', label: 'Find one you like' },
            },
        ],
    },
    {
        date: '2026-12-28',
        items: [
            {
                title: 'Add what\'s missing on a clip',
                text: 'If a clip is missing a character, a move or the animator\'s name, you can now add it yourself. Just hit Add a tag on its page. And on clips with several animators, if you know who did which part and it\'s not on there yet, you can mark where their part starts and ends. Their name then shows under the video while it plays. I check everything first, so it won\'t show up right away.',
                link: { href: '/animations', label: 'Pick a clip' },
            },
            {
                title: 'Comparisons got a big cleanup',
                text: 'Drawings should line up with the animation a lot better now, even on clips where only one scene was drawn. It still gets it wrong sometimes, so if something looks off, just hit No under the videos and I\'ll check it. And if you\'re in the mood, hit Fix it myself: stop on a frame that\'s off, find the drawing that goes with it, and the rest of the shot follows. The next person gets your fix. Also, Compare with drawings was missing some of the latest clips when sorted by Newest. They\'re all there now.',
                link: { href: '/clips/220741?compare=1', label: 'Open a comparison' },
            },
        ],
    },
    {
        date: '2026-12-27',
        items: [
            {
                title: 'Zoom in on drawings, for real',
                text: 'On iPhone, zooming in on a drawing used to turn blurry, even when the original scan was huge. Now it stays sharp, so you can actually read the little notes in the corners.',
                link: { href: '/clips/322157', label: 'Zoom in on this one' },
            },
            {
                title: 'Comparisons open faster',
                text: 'The first time someone compares a clip with its drawings, the site has to work out how they line up. That result is now kept for everyone, so the next person only waits a second or two.',
                link: { href: '/clips/220741?compare=1', label: 'Open a comparison' },
            },
        ],
    },
    {
        date: '2026-12-26',
        items: [
            {
                title: 'Both videos stay in sync',
                text: 'When comparing, the drawings could drift away from the animation if you paused, skipped around or pressed play on one side. Both sides now always move together. Playback also loops on the part that has drawings, and each side shows its frame number.',
                link: { href: '/clips/220741?compare=1', label: 'Open a comparison' },
            },
            {
                title: 'Bring your Sakugabooru favorites',
                text: 'Type your Sakugabooru username on the Favorites page and your favorites from there show up here, up to the latest 5000. No password needed. After that, the new ones you like over there come along too.',
                link: { href: '/profile', label: 'Import them' },
            },
            {
                title: 'Who animated what',
                text: 'On clips with several animators, their names now show under the video while their part plays, when someone on Sakugabooru has timed it. And at the bottom you can see more clips from each of them, not just the first one.',
                link: { href: '/clips/316590', label: 'See it on a clip' },
            },
            {
                title: 'Sorting and drawings',
                text: 'You can now sort your search by Newest or Top rated, and hit Compare with drawings to keep only the clips you can compare. View on Sakugabooru is also always there now, even when a clip has another source.',
                link: { href: '/animations?search=with_drawings', label: 'Try it' },
            },
            {
                title: 'Download a comparison',
                text: 'Open a comparison and hit Download both: one video, drawings on top, final cut below.',
                link: { href: '/clips/308743?compare=1', label: 'Try it' },
            },
            {
                title: 'Fixes',
                text: 'Some anime, characters and animators that found nothing now show up. Downloading with your browser translation on no longer crashes the page.',
            },
        ],
    },
    {
        date: '2026-12-20',
        items: [
            {
                title: 'Suggestions that fit your search',
                text: 'The buttons under the search bar used to be the same everywhere, and many of them led to an empty page. They now come from the best rated clips of what you searched, so there is always something to watch behind them.',
                link: { href: '/animations?search=mecha', label: 'Try it with Mecha' },
            },
            {
                title: 'Search in French or Spanish',
                text: 'Common words like “feu”, “cheveux” or “pelea” now bring up the right clips. I also went through the searches that found nothing and fixed the ones I could, like Naoya or Baryon Mode.',
                link: { href: '/animations?search=fighting', label: 'See fighting clips' },
            },
        ],
    },
    {
        date: '2026-12-19',
        items: [
            {
                title: 'Drawings follow the animation more closely',
                text: 'When you compare a clip with its drawings, each drawing now changes much closer to the moment the animation does, and stays on screen as long as it should. It still gets some frames wrong. If you see one, answer No under the videos and mark the frame, so I know where to look.',
                link: { href: '/clips/308743?compare=1', label: 'Open a comparison' },
            },
        ],
    },
    {
        date: '2026-12-18',
        items: [
            {
                title: 'Comparing is about 5 times faster',
                text: 'Once both videos are loaded, lining up the drawings with the final cut now takes a second or two on most clips, where it could take more than ten before. Clips you can compare also have a Compare label on their card, so you can spot them before opening.',
                link: { href: '/clips/324086?compare=1', label: 'Try a comparison' },
            },
            {
                title: 'A smarter search',
                text: 'Type the name you know, in English, Japanese or short, like AoT or DanMachi. One important word is often enough, and typos are fine. Character names work too: Sasuke brings up Naruto. You get all the clips of the anime though, not only the ones with that character, because clips are not labeled by character.',
                link: { href: '/animations?search=seishun_buta_yarou_wa_bunny_girl_senpai_no_yume_wo_minai_series', label: 'See Bunny Girl Senpai' },
            },
            {
                title: 'Pick a season or a movie',
                text: 'Many anime now have buttons to see only one season or one movie. You can also type it in the search, like “attack on titan s2”, and the seasons show up in the suggestions as you type.',
                link: { href: '/anime/my-hero-academia-series', label: 'Try it with My Hero Academia' },
            },
            {
                title: 'A page for every anime',
                text: 'Each anime now has its own page with all its clips, sorted by best or newest. The Anime and Animators pages show who is popular this week or this month.',
                link: { href: '/anime', label: 'See popular anime' },
            },
            {
                title: 'Search filters',
                text: 'Suggestions show how many clips each tag has. Click a tag to exclude it, or use Drawings only to see key animation and layouts.',
                link: { href: '/animations?search=production_materials', label: 'See drawings only' },
            },
            {
                title: 'Faster thumbnails',
                text: 'Cards show a picture right away, then a sharper one takes its place.',
            },
        ],
    },
    {
        date: '2026-12-17',
        items: [
            {
                title: 'Compare drawings and final cut',
                text: 'When the key animation of a cut is available, both videos are lined up automatically and play together.',
                link: { href: '/clips/324086?compare=1', label: 'Open a comparison' },
            },
            {
                title: 'Frame by frame player',
                text: 'Step through a clip one frame at a time, slow it down, loop a part, or share a link to an exact frame.',
            },
            {
                title: 'Favorites, accounts and comments',
                text: 'Save clips, no account needed. With an account, your favorites follow you on every device and you can comment and reply.',
                link: { href: '/profile', label: 'Open favorites' },
            },
            {
                title: 'New design',
                text: 'A darker look, bigger cards and a layout that works better on phones.',
            },
        ],
    },
];
