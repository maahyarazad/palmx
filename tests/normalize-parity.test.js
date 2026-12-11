'use strict';

// The browser (public/src/seo/normalizePath.js, ESM) and the server
// (services/seo.js, CommonJS) must agree on which page an address means, so the
// tab title in the browser never disagrees with the preview a crawler gets.

const test = require('node:test');
const assert = require('node:assert/strict');
const { cleanPath, normalizePath: serverNormalize } = require('../services/seo');
const pages = require('../public/src/seo/pages.json');

const INPUTS = [
    '/', '', '/about', '/about/', '/About', '/ABOUT/', '/about?utm=x', '/about/?utm=x', '/about#team',
    '//about//', '///', '/services', '/Services/', '/SERVICES?a=1#b', '/ABOUT/?x#y', 'about', 'Services/',
    '/nope', '/about/team', '/a//b///c/', '/%61bout', '/about%20', '/?x', '/#y', '/about//?x', ' /about',
];

test('client and server normalisation agree on every sample input', async () => {
    const { normalizePath: clientNormalize } = await import('../public/src/seo/normalizePath.js');
    for (const input of INPUTS) {
        assert.equal(clientNormalize(input), cleanPath(input), `input ${JSON.stringify(input)}`);
    }
});

test('for known routes the client path is exactly the server canonical key', async () => {
    const { normalizePath: clientNormalize } = await import('../public/src/seo/normalizePath.js');
    for (const input of INPUTS) {
        const key = serverNormalize(input, pages.routes);
        if (key !== '/') assert.equal(clientNormalize(input), key, `input ${JSON.stringify(input)}`);
    }
});

test('for unknown paths neither side matches a route (both fall back to the default)', async () => {
    const { normalizePath: clientNormalize } = await import('../public/src/seo/normalizePath.js');
    for (const input of ['/nope', '/about/team', '/a//b///c/', '/%61bout', '/about%20', ' /about']) {
        assert.equal(serverNormalize(input, pages.routes), '/', `server: ${JSON.stringify(input)}`);
        assert.ok(!(clientNormalize(input) in pages.routes), `client: ${JSON.stringify(input)}`);
    }
});
