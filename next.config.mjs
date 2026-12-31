/** @type {import('next').NextConfig} */
import bundleAnalyzer from '@next/bundle-analyzer';
import { initOpenNextCloudflareForDev } from '@opennextjs/cloudflare';

const withBundleAnalyzer = bundleAnalyzer({
    enabled: process.env.ANALYZE === 'true',
});

const securityHeaders = [
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'X-Frame-Options', value: 'DENY' },
    { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
    ...(process.env.NODE_ENV === 'production'
        ? [
            { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
            {
                key: 'Content-Security-Policy',
                value: "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://www.sakugabooru.com https://sakugabooru.com; media-src 'self' blob: https://www.sakugabooru.com https://sakugabooru.com; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
            },
        ]
        : []),
];

const nextConfig = {
    poweredByHeader: false,
    // Titre et aperçu toujours dans le <head> : la même page gardée sert aux visiteurs et aux robots.
    htmlLimitedBots: /.*/,
    async redirects() {
        // Adresse de l'ancien site, encore connue de Google.
        return [{ source: '/login', destination: '/account', permanent: true },
            // Réunie avec le reste dans le profil. Pas « permanent » : personne ne la trouve sur Google.
            { source: '/favorites', destination: '/profile', permanent: false },
            // Page « bientôt » retirée : les commentaires sont sous chaque clip.
            { source: '/community', destination: '/', permanent: true },
            // Page remplacée par le filtre « All stages » de Clips.
            { source: '/making-of', destination: '/animations?search=all_stages&sort=top', permanent: true }];
    },
    async headers() {
        return [
            {
                source: '/:path*',
                headers: securityHeaders,
            },
        ];
    },
};

export default withBundleAnalyzer(nextConfig);

// Avec « next dev » seulement : pendant la construction, il chercherait à joindre Cloudflare pour rien.
if (process.env.NODE_ENV === 'development') initOpenNextCloudflareForDev();
