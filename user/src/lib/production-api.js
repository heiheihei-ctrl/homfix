/** @param {string | undefined} configured */
function productionBaseUrl(configured, web = false) {
  if (!configured && web) return '/api';
  if (configured) {
    const url = new URL(configured);
    const isDomain = /\.[a-z]+$/i.test(url.hostname);
    const isIP = /^(?:\d{1,3}\.){3}\d{1,3}$/.test(url.hostname) || url.hostname.startsWith('[');
    if (url.protocol === 'https:' && (isDomain || isIP) &&
        !url.username && !url.password && !url.search && !url.hash) return url.href;
  }
  throw new Error('EXPO_PUBLIC_API_URL must use an HTTPS domain or IP address.');
}

module.exports = { productionBaseUrl };
