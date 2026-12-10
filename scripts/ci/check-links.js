// Checks that every internal link and asset referenced from the public HTML pages exists,
// including in-page anchors such as href="#contact" or href="index.html#services".
const fs = require('fs');
const path = require('path');

const PUBLIC_DIR = path.join(__dirname, '..', '..', 'src', 'public');
const EXTERNAL = /^(https?:|\/\/|mailto:|tel:|data:|javascript:)/i;

const htmlFiles = fs.readdirSync(PUBLIC_DIR).filter((f) => f.endsWith('.html'));
const idsCache = new Map();

function idsOf(file) {
    if (!idsCache.has(file)) {
        const html = fs.readFileSync(file, 'utf8');
        idsCache.set(file, new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])));
    }
    return idsCache.get(file);
}

const errors = [];
for (const name of htmlFiles) {
    const file = path.join(PUBLIC_DIR, name);
    const html = fs.readFileSync(file, 'utf8');
    for (const [, attr, raw] of html.matchAll(/\s(href|src)="([^"]*)"/g)) {
        const ref = raw.trim();
        if (!ref || EXTERNAL.test(ref)) continue;

        const [pathPart, anchor] = ref.split('#');
        const cleanPath = pathPart.split('?')[0];
        const target = cleanPath
            ? path.resolve(path.dirname(file), cleanPath.startsWith('/') ? path.join(PUBLIC_DIR, cleanPath) : cleanPath)
            : file;
        const resolved = fs.existsSync(target) && fs.statSync(target).isDirectory() ? path.join(target, 'index.html') : target;

        if (!fs.existsSync(resolved)) {
            errors.push(`${name}: ${attr}="${ref}" -> file not found`);
        } else if (anchor && resolved.endsWith('.html') && !idsOf(resolved).has(anchor)) {
            errors.push(`${name}: ${attr}="${ref}" -> no element with id="${anchor}"`);
        }
    }
}

if (errors.length > 0) {
    console.error(`Found ${errors.length} broken internal reference(s):\n`);
    errors.forEach((e) => console.error(`  ${e}`));
    process.exit(1);
}
console.log(`All internal links OK in ${htmlFiles.length} page(s).`);
