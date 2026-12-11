'use strict';

// SC-004: the old plain-text loading message must be gone from the client source.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const SRC = path.resolve(__dirname, '..', 'public', 'src');
const BINARY_EXT = new Set([
    '.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.ico', '.woff', '.woff2', '.ttf', '.otf', '.eot', '.map',
]);

function* walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) yield* walk(full);
        else if (!BINARY_EXT.has(path.extname(entry.name).toLowerCase())) yield full;
    }
}

test('"Loading blueprint" no longer appears anywhere in public/src', () => {
    const offenders = [];
    let scanned = 0;
    for (const file of walk(SRC)) {
        scanned += 1;
        if (/loading blueprint/i.test(fs.readFileSync(file, 'utf8'))) offenders.push(path.relative(SRC, file));
    }
    assert.ok(scanned > 10, `scanned ${scanned} files (sanity check that the walk works)`);
    assert.deepEqual(offenders, [], `legacy loading text still present in: ${offenders.join(', ')}`);
});

test('the loading state uses the Spinner component', () => {
    const app = fs.readFileSync(path.join(SRC, 'App.jsx'), 'utf8');
    assert.match(app, /FullPageSpinner/, 'App.jsx renders FullPageSpinner while site data loads');
});
