'use strict';

// Per-route link-preview (Open Graph / Twitter card) support.
// Design: specs/001-og-tags-spinner-loader/ (plan.md, contracts/page-head.md).
//
// Link-preview crawlers (Facebook, LinkedIn, X, Slack, WhatsApp, iMessage) do
// not run JavaScript, so tags set from React would never reach them. Instead,
// createPageHandler() swaps the region between the `<!-- seo:start -->` and
// `<!-- seo:end -->` markers in public/index.html for route-specific tags on
// every request.
//
// Configuration
//   SITE_URL  Public address of the site, `https://host[:port]` with no path and
//             no trailing slash, e.g. https://www.example.com. Used to build the
//             absolute og:url / og:image values that platforms require. Set it in
//             production. If unset, the address is derived from the request's
//             protocol and Host header (only if it looks like a hostname).
//             It is read on every request because .env is loaded late, by
//             services/emailService.js, after server.js has started evaluating.
//
// Adding a page
//   1. Add one entry under "routes" in public/src/seo/pages.json (title,
//      description; image is optional). Keys are lowercase, start with "/" and
//      have no trailing slash.
//   2. Add the matching <Route path="..."> in public/src/App.jsx.
//   tests/pages-data.test.js fails if the two drift apart. Nothing else needs
//   changing: the browser tab title (src/seo/PageMeta.jsx) reads the same file.
//
// NOTE: the titles and descriptions in pages.json are DRAFT copy awaiting owner
// review.

const fs = require('node:fs');

const START_MARKER = '<!-- seo:start -->';
const END_MARKER = '<!-- seo:end -->';

const SITE_URL_RE = /^https?:\/\/[^\s/]+$/i;
const HOST_RE = /^[A-Za-z0-9.-]+(:\d{1,5})?$/;

const warned = new Set();
function warnOnce(key, message) {
    if (warned.has(key)) return;
    warned.add(key);
    console.warn(message);
}

// ---------------------------------------------------------------------------
// Paths

/**
 * Normalise a request URL to a bare, lowercase path: drops ?query and #fragment,
 * collapses repeated slashes and removes a trailing slash (except for root).
 * Does not know which routes exist (see normalizePath).
 */
function cleanPath(rawUrl) {
    let p = typeof rawUrl === 'string' ? rawUrl : '';
    p = p.split('#')[0].split('?')[0].toLowerCase().replace(/\/{2,}/g, '/');
    if (!p.startsWith('/')) p = '/' + p;
    if (p.length > 1) p = p.replace(/\/+$/, '') || '/';
    return p;
}

/**
 * Canonical key for a request URL: the cleaned path if it is one of the known
 * routes, otherwise '/' (the site default). `routes` is the `routes` object of
 * pages.json (or an array of its keys).
 */
function normalizePath(rawUrl, routes) {
    const keys = Array.isArray(routes) ? routes : Object.keys(routes || {});
    const p = cleanPath(rawUrl);
    return keys.includes(p) ? p : '/';
}

// ---------------------------------------------------------------------------
// Profiles

/**
 * Merge `default` with the route override and attach absolute URLs.
 * Home ('/') and any unknown path use the default profile.
 */
function resolveProfile(pages, canonicalPath, baseUrl = '') {
    const routes = pages.routes || {};
    const hasRoute = Object.prototype.hasOwnProperty.call(routes, canonicalPath);
    const key = hasRoute ? canonicalPath : '/';
    const merged = { ...pages.default, ...(hasRoute ? routes[canonicalPath] : {}) };
    return {
        site: pages.site,
        canonicalPath: key,
        title: merged.title,
        description: merged.description,
        image: merged.image,
        url: baseUrl + key,
        imageUrl: baseUrl + merged.image.path,
    };
}

/**
 * Absolute base URL (no trailing slash) used for og:url / og:image.
 *  1. SITE_URL from the environment, read on every call because .env is loaded
 *     late (inside services/emailService.js), after server.js starts.
 *  2. Otherwise protocol + host from the request. The Host header is
 *     attacker-controlled, so it is only echoed when it looks like a hostname.
 */
function resolveBaseUrl(req, env = process.env) {
    const configured = String((env && env.SITE_URL) || '').trim().replace(/\/+$/, '');
    if (configured) {
        if (SITE_URL_RE.test(configured)) return configured;
        warnOnce(
            `site-url:${configured}`,
            `SITE_URL is ignored because it is not of the form https://host[:port]: ${JSON.stringify(configured)}`,
        );
    }

    const headers = (req && req.headers) || {};
    const forwarded = String(headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
    const proto = forwarded === 'https' || forwarded === 'http' ? forwarded : 'http';
    const host = typeof headers.host === 'string' && HOST_RE.test(headers.host) ? headers.host : 'localhost';
    return `${proto}://${host}`;
}

// ---------------------------------------------------------------------------
// Rendering

function escapeHtml(value) {
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

/** The tags that live between the seo markers (see contracts/page-head.md). */
function renderHead(profile) {
    const { site, image } = profile;
    const e = escapeHtml;
    const prop = (property, content) => `<meta property="${property}" content="${e(content)}" />`;
    const named = (name, content) => `<meta name="${name}" content="${e(content)}" />`;

    const lines = [
        `<title>${e(profile.title)}</title>`,
        named('description', profile.description),
        prop('og:site_name', site.name),
        prop('og:type', site.type),
        prop('og:locale', site.locale),
        prop('og:title', profile.title),
        prop('og:description', profile.description),
        prop('og:url', profile.url),
        prop('og:image', profile.imageUrl),
    ];
    if (profile.imageUrl.startsWith('https://')) lines.push(prop('og:image:secure_url', profile.imageUrl));
    lines.push(
        prop('og:image:type', image.type),
        prop('og:image:width', image.width),
        prop('og:image:height', image.height),
        prop('og:image:alt', image.alt),
        named('twitter:card', site.twitterCard),
        named('twitter:title', profile.title),
        named('twitter:description', profile.description),
        named('twitter:image', profile.imageUrl),
        named('twitter:image:alt', image.alt),
    );
    return lines.join('\n    ');
}

/**
 * Replace everything between the seo markers (markers included) with the
 * rendered block. Returns null if either marker is missing. Uses slicing, not
 * String#replace, so `$` sequences in titles are never interpreted.
 */
function injectHead(html, headBlock) {
    const start = html.indexOf(START_MARKER);
    if (start === -1) return null;
    const end = html.indexOf(END_MARKER, start + START_MARKER.length);
    if (end === -1) return null;
    return (
        html.slice(0, start) +
        START_MARKER + '\n    ' + headBlock + '\n    ' + END_MARKER +
        html.slice(end + END_MARKER.length)
    );
}

// ---------------------------------------------------------------------------
// Express handler

/**
 * Express handler that answers every page request with the app's index.html
 * after swapping in the route-specific head tags.
 *
 * The HTML is cached and re-read whenever the file's mtime changes, so copying
 * in a new build does not need a restart. If the seo markers are missing the
 * file is sent unmodified (and a warning is logged once): the site keeps
 * working, it just loses per-route tags.
 */
function createPageHandler({ indexHtmlPath, pages }) {
    let cached = { mtimeMs: -1, html: '' };

    async function loadTemplate() {
        const { mtimeMs } = await fs.promises.stat(indexHtmlPath);
        if (mtimeMs !== cached.mtimeMs) {
            const html = await fs.promises.readFile(indexHtmlPath, 'utf8');
            cached = { mtimeMs, html };
            if (injectHead(html, '') === null) {
                warnOnce(
                    `markers:${indexHtmlPath}:${mtimeMs}`,
                    `${indexHtmlPath} has no "${START_MARKER}" / "${END_MARKER}" markers; ` +
                    'serving it without per-route preview tags.',
                );
            }
        }
        return cached.html;
    }

    return async function pageHandler(req, res) {
        try {
            const html = await loadTemplate();
            const canonicalPath = normalizePath(req.originalUrl, pages.routes);
            const profile = resolveProfile(pages, canonicalPath, resolveBaseUrl(req));
            const injected = injectHead(html, renderHead(profile));

            // Same caching behaviour the previous res.sendFile() gave this response.
            res.set('Cache-Control', 'public, max-age=0');
            res.status(200).type('html').send(injected === null ? html : injected);
        } catch (err) {
            console.error('Failed to serve page:', err);
            res.status(500).json({ error: 'Failed to read the page' });
        }
    };
}

module.exports = {
    cleanPath,
    normalizePath,
    resolveProfile,
    resolveBaseUrl,
    renderHead,
    injectHead,
    createPageHandler,
};
