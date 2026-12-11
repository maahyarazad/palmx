'use strict';

// HTTP-level tests: starts the real server and checks what a crawler receives.
// Contract: specs/001-og-tags-spinner-loader/contracts/page-head.md

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { startServer } = require('./helpers/server');

const SITE = 'https://palmx.example';
const ROUTES = ['/', '/about', '/services'];

let withSiteUrl;   // SITE_URL configured
let withoutSiteUrl; // SITE_URL unset: base URL derived from the request

before(async () => {
    withSiteUrl = await startServer({ SITE_URL: SITE });
    withoutSiteUrl = await startServer({ SITE_URL: '' });
});

after(async () => {
    await Promise.all([withSiteUrl && withSiteUrl.stop(), withoutSiteUrl && withoutSiteUrl.stop()]);
});

const count = (haystack, needle) => haystack.split(needle).length - 1;

function metaContent(html, attr, name) {
    const re = new RegExp(`<meta ${attr}="${name}" content="([^"]*)"`);
    const m = html.match(re);
    return m ? m[1] : null;
}

function titleOf(html) {
    const m = html.match(/<title>([^<]*)<\/title>/);
    return m ? m[1] : null;
}

async function getPage(server, route) {
    const res = await fetch(server.baseUrl + route);
    return { res, html: await res.text() };
}

// Node's fetch (undici) refuses to send a custom Host header, so use http.request.
function rawGet(server, route, headers = {}) {
    return new Promise((resolve, reject) => {
        const req = http.request(
            { host: '127.0.0.1', port: server.port, path: route, method: 'GET', headers },
            (res) => {
                const chunks = [];
                res.on('data', (c) => chunks.push(c));
                res.on('end', () => resolve({ status: res.statusCode, body: Buffer.concat(chunks).toString('utf8') }));
            },
        );
        req.on('error', reject);
        req.end();
    });
}

test('each known page returns complete, mirrored, absolute preview tags without JavaScript', async () => {
    const seen = { titles: [], descriptions: [] };

    for (const route of ROUTES) {
        const { res, html } = await getPage(withSiteUrl, route);
        assert.equal(res.status, 200, route);
        assert.match(res.headers.get('content-type') || '', /^text\/html/, route);

        // Invariant 1: exactly one of each (no leftovers from the static fallback)
        assert.equal(count(html, '<title>'), 1, `${route}: <title>`);
        assert.equal(count(html, 'name="description"'), 1, `${route}: description`);
        assert.equal(count(html, 'property="og:title"'), 1, `${route}: og:title`);
        assert.equal(count(html, 'property="og:url"'), 1, `${route}: og:url`);
        assert.equal(count(html, 'property="og:image"'), 1, `${route}: og:image`);

        // Invariant 2: og/twitter mirror title and description
        const title = titleOf(html);
        const description = metaContent(html, 'name', 'description');
        assert.ok(title && description, `${route}: title and description present`);
        assert.equal(metaContent(html, 'property', 'og:title'), title, `${route}: og:title`);
        assert.equal(metaContent(html, 'name', 'twitter:title'), title, `${route}: twitter:title`);
        assert.equal(metaContent(html, 'property', 'og:description'), description, `${route}: og:description`);
        assert.equal(metaContent(html, 'name', 'twitter:description'), description, `${route}: twitter:description`);
        assert.equal(metaContent(html, 'name', 'twitter:card'), 'summary_large_image', `${route}: twitter:card`);

        // Invariant 3 and 5: absolute URLs, canonical og:url
        const expectedUrl = route === '/' ? `${SITE}/` : `${SITE}${route}`;
        assert.equal(metaContent(html, 'property', 'og:url'), expectedUrl, `${route}: og:url`);
        assert.equal(metaContent(html, 'property', 'og:image'), `${SITE}/og-share.png`, `${route}: og:image`);
        assert.equal(metaContent(html, 'name', 'twitter:image'), `${SITE}/og-share.png`, `${route}: twitter:image`);
        assert.equal(metaContent(html, 'property', 'og:image:secure_url'), `${SITE}/og-share.png`, `${route}: secure_url`);
        assert.equal(metaContent(html, 'property', 'og:image:width'), '1200');
        assert.equal(metaContent(html, 'property', 'og:image:height'), '630');
        assert.ok(metaContent(html, 'property', 'og:image:alt'), `${route}: og:image:alt`);

        // The seo region is still delimited exactly once, and the rest of the page is intact
        assert.equal(count(html, '<!-- seo:start -->'), 1);
        assert.equal(count(html, '<!-- seo:end -->'), 1);
        assert.ok(html.indexOf('<!-- seo:start -->') < html.indexOf('<!-- seo:end -->'));
        assert.ok(html.includes('<div id="root"></div>'), `${route}: app shell present`);
        assert.ok(html.includes('content="noindex, nofollow"'), `${route}: robots directive untouched`);

        seen.titles.push(title);
        seen.descriptions.push(description);
    }

    // Invariant 4: pairwise different (SC-002)
    assert.equal(new Set(seen.titles).size, ROUTES.length, `titles: ${JSON.stringify(seen.titles)}`);
    assert.equal(new Set(seen.descriptions).size, ROUTES.length, 'descriptions must differ per page');
});

test('the home page is injected, not served straight from static (research R4)', async () => {
    const { html } = await getPage(withSiteUrl, '/');
    // The static fallback in index.html has no og tags: their presence proves injection ran for "/".
    assert.equal(count(html, 'property="og:title"'), 1);
});

test('/og-share.png is a real 1200x630 PNG with caching headers (never HTML)', async () => {
    const res = await fetch(`${withSiteUrl.baseUrl}/og-share.png`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'image/png');
    assert.match(res.headers.get('cache-control') || '', /max-age=86400/);

    const body = Buffer.from(await res.arrayBuffer());
    assert.equal(body.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', 'PNG signature');
    assert.equal(body.readUInt32BE(16), 1200, 'width');
    assert.equal(body.readUInt32BE(20), 630, 'height');
    assert.ok(body.length < 300 * 1024, `image is ${body.length} bytes (< 300 KB)`);
});

test('existing static files and the API are unaffected', async () => {
    const robots = await fetch(`${withSiteUrl.baseUrl}/robots.txt`);
    assert.equal(robots.status, 200);
    assert.match(robots.headers.get('content-type') || '', /^text\/plain/);

    const api = await fetch(`${withSiteUrl.baseUrl}/api/site-data?lang=EN`);
    assert.equal(api.status, 200);
    assert.match(api.headers.get('content-type') || '', /application\/json/);
    const data = await api.json();
    assert.ok(data.companyName, 'site data has companyName');
});

test('without SITE_URL the base URL comes from the request host', async () => {
    const { status, body } = await rawGet(withoutSiteUrl, '/about', { Host: `127.0.0.1:${withoutSiteUrl.port}` });
    assert.equal(status, 200);
    assert.equal(
        metaContent(body, 'property', 'og:url'),
        `http://127.0.0.1:${withoutSiteUrl.port}/about`,
    );
    assert.equal(
        metaContent(body, 'property', 'og:image'),
        `http://127.0.0.1:${withoutSiteUrl.port}/og-share.png`,
    );
});

test('a hostile Host header is never reflected into the page (invariant 6)', async () => {
    const evil = 'evil"><script>alert(1)</script>';
    const { status, body } = await rawGet(withoutSiteUrl, '/about', { Host: evil });
    assert.equal(status, 200);
    assert.equal(count(body, '<script>alert'), 0, 'no injected script element');
    assert.equal(count(body, 'evil'), 0, 'hostile host is not echoed at all');
    assert.equal(metaContent(body, 'property', 'og:url'), 'http://localhost/about');
});

test('X-Forwarded-Proto upgrades derived URLs to https (behind a TLS proxy)', async () => {
    const { body } = await rawGet(withoutSiteUrl, '/services', {
        Host: 'palmx.test',
        'X-Forwarded-Proto': 'https',
    });
    assert.equal(metaContent(body, 'property', 'og:url'), 'https://palmx.test/services');
    assert.equal(metaContent(body, 'property', 'og:image:secure_url'), 'https://palmx.test/og-share.png');
});
