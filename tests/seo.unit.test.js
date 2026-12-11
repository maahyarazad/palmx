'use strict';

// Unit tests for the pure functions in services/seo.js.
// Contract: specs/001-og-tags-spinner-loader/contracts/page-head.md

const test = require('node:test');
const assert = require('node:assert/strict');

const {
    cleanPath,
    normalizePath,
    resolveProfile,
    resolveBaseUrl,
    renderHead,
    injectHead,
} = require('../services/seo');

const PAGES = {
    site: { name: 'PalmX', locale: 'en_US', type: 'website', twitterCard: 'summary_large_image' },
    default: {
        title: 'PalmX Software',
        description: 'Default description that is long enough to be realistic for a page.',
        image: { path: '/og-share.png', width: 1200, height: 630, type: 'image/png', alt: 'PalmX logo' },
    },
    routes: {
        '/about': { title: 'About Us – PalmX', description: 'About description that is long enough to be realistic.' },
        '/services': { title: 'Services – PalmX', description: 'Services description that is long enough to be realistic.' },
    },
};

const count = (haystack, needle) => haystack.split(needle).length - 1;

// ---------------------------------------------------------------- normalizePath

test('normalizePath: known routes resolve to their canonical key', () => {
    const cases = [
        ['/', '/'],
        ['/about', '/about'],
        ['/about/', '/about'],
        ['/About', '/about'],
        ['/ABOUT/', '/about'],
        ['/about?utm=x', '/about'],
        ['/about/?utm=x', '/about'],
        ['/about#team', '/about'],
        ['//about//', '/about'],
        ['/Services/', '/services'],
        ['/services?a=1&b=2#c', '/services'],
    ];
    for (const [input, expected] of cases) {
        assert.equal(normalizePath(input, PAGES.routes), expected, `input ${input}`);
    }
});

test('normalizePath: unknown paths fall back to the root', () => {
    for (const input of ['/nope', '/about/team', '/does/not/exist.html', '/api/unknown', '', undefined]) {
        assert.equal(normalizePath(input, PAGES.routes), '/', `input ${String(input)}`);
    }
});

test('cleanPath: normalises without needing the route table', () => {
    assert.equal(cleanPath('/ABOUT/?x#y'), '/about');
    assert.equal(cleanPath('about'), '/about');
    assert.equal(cleanPath('///'), '/');
    assert.equal(cleanPath(''), '/');
});

// ---------------------------------------------------------------- resolveProfile

test('resolveProfile: home uses the default profile', () => {
    const p = resolveProfile(PAGES, '/', 'https://palmx.example');
    assert.equal(p.title, 'PalmX Software');
    assert.equal(p.url, 'https://palmx.example/');
    assert.equal(p.imageUrl, 'https://palmx.example/og-share.png');
    assert.equal(p.site.name, 'PalmX');
});

test('resolveProfile: route fields override default, image is inherited', () => {
    const p = resolveProfile(PAGES, '/about', 'https://palmx.example');
    assert.equal(p.title, 'About Us – PalmX');
    assert.equal(p.description, PAGES.routes['/about'].description);
    assert.equal(p.url, 'https://palmx.example/about');
    assert.deepEqual(p.image, PAGES.default.image);
});

test('resolveProfile: unknown canonical path behaves like the default', () => {
    const p = resolveProfile(PAGES, '/whatever', 'https://palmx.example');
    assert.equal(p.title, PAGES.default.title);
    assert.equal(p.url, 'https://palmx.example/');
});

// ---------------------------------------------------------------- resolveBaseUrl

test('resolveBaseUrl: SITE_URL wins and trailing slashes are stripped', () => {
    const req = { headers: { host: 'ignored.test' } };
    assert.equal(resolveBaseUrl(req, { SITE_URL: 'https://palmx.example' }), 'https://palmx.example');
    assert.equal(resolveBaseUrl(req, { SITE_URL: 'https://palmx.example/' }), 'https://palmx.example');
    assert.equal(resolveBaseUrl(req, { SITE_URL: 'http://localhost:5605//' }), 'http://localhost:5605');
});

test('resolveBaseUrl: an invalid SITE_URL is ignored (falls back to the request)', () => {
    const req = { headers: { host: 'palmx.test' } };
    for (const bad of ['palmx.example', 'ftp://palmx.example', 'https://palmx.example/base', 'https://a b.example', '  ']) {
        assert.equal(resolveBaseUrl(req, { SITE_URL: bad }), 'http://palmx.test', `SITE_URL ${JSON.stringify(bad)}`);
    }
});

test('resolveBaseUrl: derives protocol and host from the request when SITE_URL is unset', () => {
    assert.equal(resolveBaseUrl({ headers: { host: 'palmx.test' } }, {}), 'http://palmx.test');
    assert.equal(resolveBaseUrl({ headers: { host: 'palmx.test:5605' } }, { SITE_URL: '' }), 'http://palmx.test:5605');
    assert.equal(
        resolveBaseUrl({ headers: { host: 'palmx.test', 'x-forwarded-proto': 'https' } }, {}),
        'https://palmx.test',
    );
    assert.equal(
        resolveBaseUrl({ headers: { host: 'palmx.test', 'x-forwarded-proto': 'https, http' } }, {}),
        'https://palmx.test',
        'first token of X-Forwarded-Proto is used',
    );
});

test('resolveBaseUrl: ignores unsupported protocols and unsafe hosts', () => {
    assert.equal(
        resolveBaseUrl({ headers: { host: 'palmx.test', 'x-forwarded-proto': 'javascript' } }, {}),
        'http://palmx.test',
    );
    for (const host of ['evil"><script>alert(1)</script>', 'a b', 'host/with/path', '[::1]:5605', '', undefined]) {
        assert.equal(
            resolveBaseUrl({ headers: { host } }, {}),
            'http://localhost',
            `host ${JSON.stringify(host)}`,
        );
    }
    assert.equal(resolveBaseUrl({}, {}), 'http://localhost', 'missing headers object');
});

test('resolveBaseUrl: reads SITE_URL at call time, not at module load', () => {
    const req = { headers: { host: 'palmx.test' } };
    const env = {};
    assert.equal(resolveBaseUrl(req, env), 'http://palmx.test');
    env.SITE_URL = 'https://late.example';
    assert.equal(resolveBaseUrl(req, env), 'https://late.example');
});

// ---------------------------------------------------------------- renderHead

test('renderHead: emits each required tag exactly once, mirrored across og/twitter', () => {
    const profile = resolveProfile(PAGES, '/about', 'https://palmx.example');
    const head = renderHead(profile);

    assert.equal(count(head, '<title>'), 1);
    assert.equal(count(head, 'name="description"'), 1);
    for (const key of ['og:title', 'og:description', 'og:url', 'og:image', 'og:site_name', 'og:type', 'og:locale']) {
        assert.equal(count(head, `property="${key}"`), 1, key);
    }
    assert.match(head, /<title>About Us – PalmX<\/title>/);
    assert.match(head, /property="og:title" content="About Us – PalmX"/);
    assert.match(head, /name="twitter:title" content="About Us – PalmX"/);
    assert.match(head, new RegExp(`name="description" content="${PAGES.routes['/about'].description}"`));
    assert.match(head, new RegExp(`property="og:description" content="${PAGES.routes['/about'].description}"`));
    assert.match(head, new RegExp(`name="twitter:description" content="${PAGES.routes['/about'].description}"`));
    assert.match(head, /property="og:url" content="https:\/\/palmx\.example\/about"/);
    assert.match(head, /property="og:image" content="https:\/\/palmx\.example\/og-share\.png"/);
    assert.match(head, /name="twitter:image" content="https:\/\/palmx\.example\/og-share\.png"/);
    assert.match(head, /property="og:image:width" content="1200"/);
    assert.match(head, /property="og:image:height" content="630"/);
    assert.match(head, /property="og:image:type" content="image\/png"/);
    assert.match(head, /property="og:image:alt" content="PalmX logo"/);
    assert.match(head, /name="twitter:card" content="summary_large_image"/);
    assert.match(head, /property="og:type" content="website"/);
    assert.match(head, /property="og:locale" content="en_US"/);
    assert.match(head, /property="og:site_name" content="PalmX"/);
});

test('renderHead: og:image:secure_url only for https', () => {
    const secure = renderHead(resolveProfile(PAGES, '/', 'https://palmx.example'));
    const insecure = renderHead(resolveProfile(PAGES, '/', 'http://palmx.test'));
    assert.equal(count(secure, 'og:image:secure_url'), 1);
    assert.equal(count(insecure, 'og:image:secure_url'), 0);
});

test('renderHead: escapes every interpolated value', () => {
    const hostile = structuredClone(PAGES);
    hostile.default.title = 'Evil "><script>alert(1)</script> & \'co\'';
    hostile.default.description = '<img src=x onerror=alert(1)> "quoted"';
    hostile.default.image.alt = '"><svg onload=alert(1)>';
    const head = renderHead(resolveProfile(hostile, '/', 'https://palmx.example'));

    assert.equal(count(head, '<script'), 0, 'no script element is created');
    assert.equal(count(head, '<img'), 0, 'no img element is created');
    assert.equal(count(head, '<svg'), 0, 'no svg element is created');
    assert.ok(head.includes('Evil &quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt; &amp; &#39;co&#39;'));
    // 18 = description + 5 og site tags + og:title/description/url + 6 og:image tags
    // (incl. secure_url on https) + 5 twitter tags; hostile content must not change it.
    assert.equal(count(head, '<meta'), 18, 'tag structure is unchanged by hostile content');
});

test('renderHead: a replacement-pattern-looking title is kept literally', () => {
    const odd = structuredClone(PAGES);
    odd.default.title = 'Price $& $1 $$ list';
    const head = renderHead(resolveProfile(odd, '/', 'https://palmx.example'));
    assert.ok(head.includes('<title>Price $&amp; $1 $$ list</title>'));
});

// ---------------------------------------------------------------- injectHead

const HTML = [
    '<!doctype html><html><head>',
    '    <meta charset="UTF-8" />',
    '    <!-- seo:start -->',
    '    <title>Static</title>',
    '    <meta name="description" content="Static description" />',
    '    <!-- seo:end -->',
    '    <meta name="robots" content="noindex, nofollow" />',
    '</head><body></body></html>',
].join('\n');

test('injectHead: replaces only the marker region', () => {
    const out = injectHead(HTML, '<title>Dynamic</title>');
    assert.ok(out.includes('<title>Dynamic</title>'));
    assert.equal(count(out, 'Static'), 0, 'static fallback removed');
    assert.equal(count(out, '<!-- seo:start -->'), 1);
    assert.equal(count(out, '<!-- seo:end -->'), 1);
    assert.ok(out.startsWith('<!doctype html><html><head>\n    <meta charset="UTF-8" />\n'));
    assert.ok(out.endsWith('<meta name="robots" content="noindex, nofollow" />\n</head><body></body></html>'));
});

test('injectHead: does not interpret $ patterns in the replacement', () => {
    const out = injectHead(HTML, '<title>Price $& $1 $` $\' $$</title>');
    assert.ok(out.includes('<title>Price $& $1 $` $\' $$</title>'));
});

test('injectHead: returns null when a marker is missing or out of order', () => {
    assert.equal(injectHead('<head></head>', 'x'), null);
    assert.equal(injectHead('<!-- seo:start --><title></title>', 'x'), null);
    assert.equal(injectHead('<title></title><!-- seo:end -->', 'x'), null);
    assert.equal(injectHead('<!-- seo:end --><!-- seo:start -->', 'x'), null);
});
