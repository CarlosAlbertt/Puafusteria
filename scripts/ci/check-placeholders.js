// Fails if any public page still contains draft placeholders that must never reach production.
const fs = require('fs');
const path = require('path');

const PUBLIC_DIR = path.join(__dirname, '..', '..', 'src', 'public');

// Each rule describes one kind of placeholder left while drafting content.
const RULES = [
    { name: 'pending value', pattern: /\[PENDIENTE[^\]]*\]/i },
    { name: 'TODO highlight', pattern: /class="[^"]*\b(todo|funding-todo)\b[^"]*"/ },
    { name: 'draft note box', pattern: /class="[^"]*\blegal-note\b[^"]*"/ },
    { name: 'remove-before-publishing notice', pattern: /eliminar antes de publicar/i },
    { name: 'uppercase bracket placeholder', pattern: /\[[A-ZÁÉÍÓÚÑÜ][A-ZÁÉÍÓÚÑÜ ,.\/-]{2,}\]/ },
];

function listHtmlFiles(dir) {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) return listHtmlFiles(full);
        return entry.name.endsWith('.html') ? [full] : [];
    });
}

const findings = [];
for (const file of listHtmlFiles(PUBLIC_DIR)) {
    const lines = fs.readFileSync(file, 'utf8').split('\n');
    lines.forEach((line, index) => {
        for (const rule of RULES) {
            const match = line.match(rule.pattern);
            if (match) {
                findings.push(`${path.relative(process.cwd(), file)}:${index + 1}  ${rule.name}: ${match[0]}`);
            }
        }
    });
}

if (findings.length > 0) {
    console.error(`Found ${findings.length} draft placeholder(s). Fill them in before merging:\n`);
    findings.forEach((f) => console.error(`  ${f}`));
    process.exit(1);
}
console.log('No draft placeholders found.');
