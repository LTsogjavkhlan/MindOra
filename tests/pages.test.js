// Checks on the source files themselves; no server needed.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const pages = fs.readdirSync(root).filter((file) => file.endsWith('.html'));
const scripts = ['src/main.js', ...fs.readdirSync(path.join(root, 'public/js')).filter((f) => f.endsWith('.js')).map((f) => `public/js/${f}`)];

// The security policy in vercel.json silently blocks these on the live site.
test('no inline scripts or onclick-style attributes', () => {
    for (const page of pages) {
        for (const [, attributes, code] of read(page).matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
            assert.ok(!code.trim() || attributes.includes('application/ld+json'), `${page}: inline <script>`);
        }
    }
    for (const file of [...pages, ...scripts]) {
        assert.doesNotMatch(read(file), /<[a-z][^<>]*\son[a-z]+=["']/i, `${file}: inline event handler`);
    }
});

test('every smaller photo that the pages ask for exists', () => {
    const source = read('public/js/html-utils.js');
    const list = source.slice(source.indexOf('const BUNDLED_IMAGE_WIDTHS'), source.indexOf('const CLOUDINARY_WIDTHS'));
    const widths = new Function(`${list}; return BUNDLED_IMAGE_WIDTHS;`)();
    const files = Object.entries(widths).flatMap(([name, sizes]) => sizes.map((w) => `/assets/images/opt/${name.replace(/\.\w+$/, '')}-${w}.webp`));
    pages.forEach((page) => files.push(...(read(page).match(/\/assets\/images\/[\w./-]+/g) || [])));
    assert.ok(files.length > 30);
    for (const file of files) assert.ok(fs.existsSync(path.join(root, 'public', file)), `${file} is missing`);
});

test('structured data on every page is valid JSON', () => {
    for (const page of pages) {
        for (const [, json] of read(page).matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) JSON.parse(json);
    }
});
