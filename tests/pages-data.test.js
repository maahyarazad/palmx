'use strict';

// Validates public/src/seo/pages.json (the single source of truth for page
// previews). The JSON Schema in specs/001-og-tags-spinner-loader/contracts/
// documents the contract; these plain assertions enforce it without adding a
// validator dependency.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const pages = require('../public/src/seo/pages.json');

const profiles = [['default', pages.default], ...Object.entries(pages.routes)];

function checkImage(image, label) {
    assert.ok(image && typeof image === 'object', `${label}.image is an object`);
    assert.match(image.path, /^\/\S+$/, `${label}.image.path starts with /`);
    assert.ok(Number.isInteger(image.width) && image.width >= 600, `${label}.image.width >= 600`);
    assert.ok(Number.isInteger(image.height) && image.height >= 315, `${label}.image.height >= 315`);
    assert.match(image.type, /^image\/(png|jpeg|webp)$/, `${label}.image.type`);
    assert.ok(typeof image.alt === 'string' && image.alt.length >= 1 && image.alt.length <= 420, `${label}.image.alt`);
}

test('pages.json: site block is complete', () => {
    const { site } = pages;
    assert.ok(site.name && site.name.length <= 60);
    assert.match(site.locale, /^[a-z]{2}_[A-Z]{2}$/);
    assert.ok(site.type);
    assert.ok(['summary', 'summary_large_image'].includes(site.twitterCard));
});

test('pages.json: has no top-level keys beyond site/default/routes', () => {
    assert.deepEqual(Object.keys(pages).sort(), ['default', 'routes', 'site']);
});

test('pages.json: every profile has a title and description within limits', () => {
    for (const [label, profile] of profiles) {
        assert.equal(typeof profile.title, 'string', `${label}.title`);
        assert.ok(profile.title.length >= 1 && profile.title.length <= 60, `${label}.title length ${profile.title.length}`);
        assert.equal(typeof profile.description, 'string', `${label}.description`);
        assert.ok(
            profile.description.length >= 50 && profile.description.length <= 160,
            `${label}.description length ${profile.description.length} (50-160)`,
        );
    }
});

test('pages.json: default has an image and any route image override is valid', () => {
    checkImage(pages.default.image, 'default');
    for (const [label, profile] of profiles.slice(1)) {
        if (profile.image !== undefined) checkImage(profile.image, label);
    }
});

test('pages.json: titles are pairwise distinct and descriptions are pairwise distinct (SC-002)', () => {
    const titles = profiles.map(([, p]) => p.title);
    const descriptions = profiles.map(([, p]) => p.description);
    assert.equal(new Set(titles).size, titles.length, `titles: ${JSON.stringify(titles)}`);
    assert.equal(new Set(descriptions).size, descriptions.length, 'descriptions must differ between pages');
});

test('pages.json: route keys are canonical and the home page uses the default', () => {
    assert.ok(!('/' in pages.routes), "'/' must not be a route key (home uses default)");
    for (const key of Object.keys(pages.routes)) {
        assert.match(key, /^\/[a-z0-9][a-z0-9/_-]*$/, `route key ${key}`);
        assert.ok(!key.endsWith('/'), `route key ${key} has no trailing slash`);
    }
});

test('pages.json: every route key has a matching <Route path> in App.jsx (guards drift, FR-009)', () => {
    const app = fs.readFileSync(path.join(ROOT, 'public', 'src', 'App.jsx'), 'utf8');
    for (const key of Object.keys(pages.routes)) {
        assert.ok(app.includes(`path="${key}"`), `App.jsx has no <Route path="${key}">`);
    }
});
