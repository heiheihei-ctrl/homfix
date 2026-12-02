/**
 * Locale parity audit.
 *
 * Fails the build when a locale is missing a key, has an empty string, or uses a
 * different set of `{{placeholders}}` than English. Run with `npm run audit:i18n`.
 */
const fs = require('node:fs');
const path = require('node:path');

const LOCALES_DIR = path.join(__dirname, '..', 'src', 'locales');
const LOCALES = ['en', 'ms', 'zh-CN', 'zh-TW'];
const PLACEHOLDER = /\{\{(\w+)\}\}/g;

function flatten(value, prefix = '', out = {}) {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    for (const [key, child] of Object.entries(value)) {
      flatten(child, prefix ? `${prefix}.${key}` : key, out);
    }
    return out;
  }
  out[prefix] = value;
  return out;
}

function placeholders(text) {
  return [...String(text).matchAll(PLACEHOLDER)].map((match) => match[1]).sort();
}

const bundles = Object.fromEntries(
  LOCALES.map((code) => [
    code,
    flatten(JSON.parse(fs.readFileSync(path.join(LOCALES_DIR, `${code}.json`), 'utf8'))),
  ]),
);

const reference = bundles.en;
const problems = [];

for (const code of LOCALES) {
  const bundle = bundles[code];

  for (const key of Object.keys(reference)) {
    if (!(key in bundle)) {
      problems.push(`${code}: missing "${key}"`);
      continue;
    }
    if (typeof bundle[key] !== 'string' || bundle[key].trim() === '') {
      problems.push(`${code}: empty "${key}"`);
    }
    const expected = placeholders(reference[key]).join(',');
    const actual = placeholders(bundle[key]).join(',');
    if (expected !== actual) {
      problems.push(`${code}: placeholder mismatch "${key}" (en: ${expected || 'none'}, ${code}: ${actual || 'none'})`);
    }
  }

  for (const key of Object.keys(bundle)) {
    if (!(key in reference)) problems.push(`${code}: extra "${key}"`);
  }
}

if (problems.length > 0) {
  console.error(`i18n audit failed with ${problems.length} issue(s):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}

console.log(`i18n audit passed: ${Object.keys(reference).length} keys × ${LOCALES.length} locales`);
