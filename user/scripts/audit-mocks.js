const fs = require('fs');
const path = require('path');

const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const walk = (dir, out = []) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
};

const sourceFiles = walk('src').filter((file) => /\.(ts|tsx)$/.test(file));
const source = sourceFiles.map((file) => fs.readFileSync(file, 'utf8')).join('\n');

// 1. Icons referenced in code and mock data must exist in the MaterialCommunityIcons glyph map.
const glyphs = readJson(
  'node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/MaterialCommunityIcons.json',
);
const usedIcons = new Set([...source.matchAll(/name=["']([a-z0-9-]+)["']/g)].map((m) => m[1]));
for (const file of fs.readdirSync('src/mocks/data')) {
  const text = fs.readFileSync(path.join('src/mocks/data', file), 'utf8');
  for (const match of text.matchAll(/"icon":\s*"([a-z0-9-]+)"/g)) usedIcons.add(match[1]);
}
console.log('icons used:', usedIcons.size);
console.log(
  'icons missing from glyphmap:',
  [...usedIcons].filter((name) => !(name in glyphs)),
);

// 2. Mock cross references.
const services = readJson('src/mocks/data/services.json');
const serviceIds = new Set(services.map((service) => service.id));
const categories = readJson('src/mocks/data/categories.json').map((category) => category.id);
const home = readJson('src/mocks/data/home.json');
const orders = readJson('src/mocks/data/orders.json');
const cases = readJson('src/mocks/data/cases.json');
const favorites = readJson('src/mocks/data/favorites.json');

console.log('home floors/hero missing services:', [
  ...home.floors.flatMap((floor) => floor.serviceIds),
  home.hero.serviceId,
].filter((id) => !serviceIds.has(id)));
console.log(
  'orders/cases/favorites missing services:',
  [
    ...orders.map((order) => order.serviceId),
    ...cases.map((item) => item.serviceId).filter(Boolean),
    ...favorites,
  ].filter((id) => !serviceIds.has(id)),
);
console.log(
  'services with unknown category:',
  [...new Set(services.map((service) => service.categoryId))].filter(
    (id) => !categories.includes(id),
  ),
);

// 3. Translation keys used with literal t('key') must exist in en.json.
const en = readJson('src/locales/en.json');
const flatten = (object, prefix = '') =>
  Object.entries(object).flatMap(([key, value]) =>
    typeof value === 'object' ? flatten(value, `${prefix}${key}.`) : [`${prefix}${key}`],
  );
const keys = new Set(flatten(en));
const literalKeys = new Set([...source.matchAll(/\bt\(\s*'([^']+)'/g)].map((m) => m[1]));
console.log('translation keys missing:', [...literalKeys].filter((key) => !keys.has(key)));

// 4. Dynamic prefixes (t(`orders.state.${x}`)) must resolve for every known value.
const stateKeys = Object.keys(en.orders.state);
const stageKeys = Object.keys(en.orders.stage);
console.log(
  'states used by code without copy:',
  [...new Set([...orders.map((order) => order.state)])].filter(
    (state) => !stateKeys.includes(state),
  ),
);
console.log('stage copy:', stageKeys.length);

// 5. Every locale must mirror the English key set.
const localeKeys = ['ms', 'zh'].map((locale) => ({
  locale,
  keys: flatten(readJson(`src/locales/${locale}.json`)),
}));
for (const entry of localeKeys) {
  const missing = [...keys].filter((key) => !entry.keys.includes(key));
  const extra = entry.keys.filter((key) => !keys.has(key));
  console.log(`${entry.locale}: missing ${missing.length}, extra ${extra.length}`);
}
