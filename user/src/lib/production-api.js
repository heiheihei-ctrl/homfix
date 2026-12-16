/** @param {string | undefined} configured */
function productionBaseUrl(configured, web = false) {
  if (!configured && web) return '/api';
  if (configured) {
    const url = new URL(configured);
    if (url.protocol === 'https:' && /\.[a-z]+$/i.test(url.hostname) &&
        !url.username && !url.password && !url.search && !url.hash) return url.href;
  }
  throw new Error('EXPO_PUBLIC_API_URL must use an HTTPS domain.');
}

module.exports = { productionBaseUrl };
