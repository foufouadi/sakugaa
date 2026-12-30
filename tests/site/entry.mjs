// Le vrai Worker du site, avec une imitation de ce qui n'existe pas sur un ordinateur : l'outil vidéo et les e-mails de Cloudflare.
import worker from './worker.js';
export * from './worker.js';

const media = tool => ({
    input: video => {
        const options = {};
        const chain = {
            transform(more) { Object.assign(options, more); return chain; },
            output(more) {
                Object.assign(options, more);
                return { response: async () => {
                    await new Response(video).arrayBuffer();
                    return tool.fetch(`http://media/?mode=${options.mode}`);
                } };
            },
        };
        return chain;
    },
});
const imitate = env => ({
    ...env,
    MEDIA: media(env.OUTSIDE),
    EMAIL: { send: message => env.OUTSIDE.fetch('http://mail/', { method: 'POST', body: JSON.stringify(message) }) },
});
/** Le formulaire de contact n'accepte que l'adresse du vrai site. */
const fromSite = request => {
    if (new URL(request.url).pathname !== '/api/contact' || !request.headers.get('origin')?.startsWith('http://localhost:')) return request;
    const headers = new Headers(request.headers);
    headers.set('origin', 'https://sakugaa.com');
    return new Request(request, { headers });
};

const site = {
    fetch: (request, env, ctx) => worker.fetch(fromSite(request), imitate(env), ctx),
    scheduled: (controller, env, ctx) => worker.scheduled(controller, imitate(env), ctx),
};
export default site;
