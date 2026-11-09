import path from 'node:path';

import createMDX from '@next/mdx';
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  cacheComponents: true,
  // `npm run dev -- --hostname 0.0.0.0` (launch config "website-lan"): let phones on the home network load the dev
  // server's scripts. Development only; production is not affected.
  allowedDevOrigins: ['192.168.*.*', '10.*.*.*', '172.16.*.*', '*.local'],
  partialPrefetching: true,
  // Blog posts are MDX files in content/blog, imported by app/blog/[slug]/page.tsx.
  pageExtensions: ['ts', 'tsx', 'md', 'mdx'],
  // Languages (lib/i18n.ts): English at the plain URLs, French under /fr. Every page lives in app/[lang], so plain URLs
  // are served from /en/... behind the scenes. These run after static files and API routes, so neither is touched.
  async rewrites() {
    return {
      beforeFiles: [],
      afterFiles: [
        { source: '/', destination: '/en' },
        { source: '/:path((?!fr(?:/|$)|en(?:/|$)).*)', destination: '/en/:path' },
      ],
      fallback: [],
    };
  },
  // /en/... is the same page as /...: send people (and search engines) to the one real address.
  async redirects() {
    return [
      // The site's address is boshplus.vercel.app (NEXT_PUBLIC_SITE_URL); the project's first address still works and
      // forwards there, path and query kept. Not /api/ (webhooks don't follow redirects) or /_next/ (files of pages
      // already open).
      {
        source: '/:path((?!api/|_next/).*)',
        has: [{ type: 'host', value: 'boshplus-website.vercel.app' }],
        destination: 'https://boshplus.vercel.app/:path',
        permanent: true,
      },
      { source: '/en', destination: '/', permanent: true },
      // …except the share image, which the page's own metadata links to as /en/opengraph-image (crawlers want no redirect).
      { source: '/en/:path((?!opengraph-image).*)', destination: '/:path', permanent: true },
    ];
  },
  // Safe, standard security headers on every response. No Content-Security-Policy yet: the site uses inline theme and
  // JSON-LD scripts, so a CSP needs nonces and a careful pass of its own.
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
        ],
      },
    ];
  },
  images: {
    formats: ['image/avif', 'image/webp'],
  },
  turbopack: {
    // website/ lives inside the Expo app's repo; keep Turbopack's root here, not at the repo root.
    root: path.join(__dirname),
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
};

const withMDX = createMDX({});

export default withMDX(nextConfig);
