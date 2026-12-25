// W7 anti-bloat guard: node tests/guard.mjs [repo root]
// Counts the pages (VIEWS.x = …) and the size of the app's own code, and fails when either grew past
// tests/guard-baseline.json — unless the pull request carries the label “approved-feature” (env APPROVED=true).
// env GUARD_BASE = the base branch's guard-baseline.json (CI, pull requests): raising a limit needs the label too.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(process.argv[2] || path.join(HERE, '..'));
const APPROVED = process.env.APPROVED === 'true';
const GROW = 1.05;
const base = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/guard-baseline.json'), 'utf8'));

const files = fs.readdirSync(ROOT).filter(f => /^pwa-.*\.js$/.test(f)).sort();
const names = new Set();
for (const f of files) {
  const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
  for (const m of src.matchAll(/\bVIEWS(?:\.([A-Za-z_$][\w$]*)|\[\s*['"]([^'"]+)['"]\s*\])\s*=(?!=)/g)) names.add(m[1] || m[2]);
}
names.delete('new');   // not a page: the home-screen shortcut, it opens the form picker over the project page
const bytes = files.concat('index.html').reduce((n, f) => n + fs.statSync(path.join(ROOT, f)).size, 0);
const maxBytes = Math.floor(base.js_bytes * GROW);

const bad = [];
if (names.size > base.views_max) bad.push(`pages: ${names.size}, limit ${base.views_max} (${[...names].sort().join(', ')})`);
if (bytes > maxBytes) bad.push(`app code: ${bytes} bytes, limit ${maxBytes} (baseline ${base.js_bytes} + 5%)`);
if (process.env.GUARD_BASE && fs.existsSync(process.env.GUARD_BASE)) {
  const was = JSON.parse(fs.readFileSync(process.env.GUARD_BASE, 'utf8'));
  for (const k of ['views_max', 'js_bytes', 'plus_max']) if (base[k] > was[k]) bad.push(`baseline ${k} raised: ${was[k]} → ${base[k]}`);
}
console.log(`guard: ${names.size}/${base.views_max} pages, ${bytes}/${maxBytes} bytes`);
for (const b of bad) console.log(`${APPROVED ? '::warning::' : '::error::'}guard: ${b}`);
if (bad.length && !APPROVED) {
  console.log('The app may not grow without approval: remove something, or ask the owner for the “approved-feature” label on the pull request.');
  process.exit(1);
}
if (bad.length) console.log('allowed: the pull request is labelled approved-feature');
