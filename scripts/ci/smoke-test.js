// Opens every public page in headless Chromium against a running server and fails on
// JavaScript errors, same-origin console errors, failed same-origin requests
// or i18n keys missing from a language.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';
const PUBLIC_DIR = path.join(__dirname, '..', '..', 'src', 'public');
// By default every top-level public page is checked, so new pages are covered automatically.
const PAGES = process.env.SMOKE_PAGES
    ? process.env.SMOKE_PAGES.split(',')
    : fs.readdirSync(PUBLIC_DIR).filter((f) => f.endsWith('.html')).map((f) => (f === 'index.html' ? '/' : `/${f}`));

(async () => {
    const browser = await chromium.launch();
    const origin = new URL(BASE_URL).origin;
    const problems = [];

    for (const pagePath of PAGES) {
        const page = await browser.newPage();
        const url = new URL(pagePath, BASE_URL).href;

        page.on('pageerror', (err) => problems.push(`${pagePath}: JS error: ${err.message}`));
        page.on('console', (msg) => {
            // Third-party outages (fonts, CDNs) must not break the build: only our own origin counts.
            const location = msg.location().url || '';
            if (msg.type() === 'error' && (!location || location.startsWith(origin))) {
                problems.push(`${pagePath}: console error: ${msg.text()}`);
            }
        });
        page.on('response', (res) => {
            if (res.url().startsWith(origin) && res.status() >= 400) {
                problems.push(`${pagePath}: HTTP ${res.status()} for ${res.url()}`);
            }
        });

        const response = await page.goto(url, { waitUntil: 'load', timeout: 30000 });
        if (!response || !response.ok()) {
            problems.push(`${pagePath}: page returned HTTP ${response ? response.status() : 'no response'}`);
        }

        // Every data-i18n key used on the page must exist in both languages (index page uses js/i18n.js).
        const missing = await page.evaluate(() => {
            if (typeof TRANSLATIONS === 'undefined') return [];
            const keys = [...document.querySelectorAll('[data-i18n]')].map((el) => el.getAttribute('data-i18n'));
            return Object.keys(TRANSLATIONS).flatMap((lang) =>
                [...new Set(keys)].filter((k) => TRANSLATIONS[lang][k] === undefined).map((k) => `${lang}:${k}`));
        });
        missing.forEach((k) => problems.push(`${pagePath}: missing translation ${k}`));

        console.log(`checked ${pagePath}`);
        await page.close();
    }

    await browser.close();

    if (problems.length > 0) {
        console.error(`\nSmoke test found ${problems.length} problem(s):`);
        problems.forEach((p) => console.error(`  ${p}`));
        process.exit(1);
    }
    console.log('Smoke test passed.');
})().catch((err) => {
    console.error(err);
    process.exit(1);
});
