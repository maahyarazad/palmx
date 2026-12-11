'use strict';

// User Story 3: unusual spellings and unknown addresses still get valid,
// on-brand preview tags. Contract: specs/001-og-tags-spinner-loader/contracts/page-head.md

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { startServer } = require('./helpers/server');

const SITE = 'https://palmx.example';
const pages = require('../public/src/seo/pages.json');

let server;
before(async () => { server = await startServer({ SITE_URL: SITE }); });
after(async () => { if (server) await server.stop(); });

function metaContent(html, attr, name) {
    const m = html.match(new RegExp(`<meta ${attr}="${name}" content="([^"]*)"`));
    return m ? m[1] : null;
}
const titleOf = (html) => (html.match(/<title>([^<]*)<\/title>/) || [])[1] || null;

async function page(route) {
    const res = await fetch(server.baseUrl + route);
    return { status: res.status, html: await res.text() };
}

test('spelling variants of a known page get that page\'s tags and its canonical og:url', async () => {
    const variants = {
        '/about': ['/about/', '/About', '/ABOUT/', '/about?utm_source=x', '/about/?utm_source=x', '/about#team', '//about'],
        '/services': ['/Services/', '/SERVICES', '/services?x=1&y=2'],
    };
    for (const [canonical, spellings] of Object.entries(variants)) {
        for (const spelling of spellings) {
            const { status, html } = await page(spelling);
            assert.equal(status, 200, spelling);
            assert.equal(titleOf(html), pages.routes[canonical].title, `${spelling}: title`);
            assert.equal(metaContent(html, 'property', 'og:url'), `${SITE}${canonical}`, `${spelling}: og:url`);
        }
    }
});

test('unknown addresses get the site default with the site root as og:url, status 200', async () => {
    for (const route of ['/nope', '/about/team', '/does/not/exist.html', '/services/extra/segments', '/index.html', '/privacy-policy']) {
        const { status, html } = await page(route);
        assert.equal(status, 200, `${route}: status unchanged from today (200)`);
        assert.equal(titleOf(html), pages.default.title, `${route}: default title`);
        assert.equal(metaContent(html, 'property', 'og:description'), pages.default.description, `${route}: default description`);
        assert.equal(metaContent(html, 'property', 'og:url'), `${SITE}/`, `${route}: og:url is the site root`);
        assert.equal(metaContent(html, 'property', 'og:image'), `${SITE}${pages.default.image.path}`, `${route}: image`);
    }
});

test('HEAD requests succeed and return no body', async () => {
    const result = await new Promise((resolve, reject) => {
        const req = http.request(
            { host: '127.0.0.1', port: server.port, path: '/about', method: 'HEAD' },
            (res) => {
                let bytes = 0;
                res.on('data', (c) => { bytes += c.length; });
                res.on('end', () => resolve({ status: res.statusCode, type: res.headers['content-type'], bytes }));
            },
        );
        req.on('error', reject);
        req.end();
    });
    assert.equal(result.status, 200);
    assert.match(result.type || '', /^text\/html/);
    assert.equal(result.bytes, 0);
});

test('API routes are not captured by the page handler', async () => {
    const res = await fetch(`${server.baseUrl}/api/site-data?lang=DE`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type') || '', /application\/json/);
});

test('hostile paths cannot inject markup into the head', async () => {
    const { status, html } = await page('/about%22%3E%3Cscript%3Ealert(1)%3C/script%3E');
    assert.equal(status, 200);
    assert.equal(html.split('<script>alert').length - 1, 0);
    assert.equal(metaContent(html, 'property', 'og:url'), `${SITE}/`);
});
