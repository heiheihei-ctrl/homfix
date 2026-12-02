const http = require('node:http');
const https = require('node:https');

function withApiProxy(config) {
  const previousEnhancer = config.server.enhanceMiddleware;
  config.server.enhanceMiddleware = (middleware, server) => {
    const next = previousEnhancer ? previousEnhancer(middleware, server) : middleware;
    const baseUrl = process.env.EXPO_PUBLIC_API_URL?.trim();
    if (!baseUrl) return next;

    const target = new URL(baseUrl);
    const transport = target.protocol === 'https:' ? https : http;
    return (request, response, callback) => {
      const path = request.url ?? '';
      if (!/^\/(?:api|uploads)(?:\/|\?|$)/.test(path)) {
        return next(request, response, callback);
      }

      const headers = { ...request.headers, host: target.host };
      delete headers.origin;
      delete headers.connection;
      const upstream = transport.request(target, { method: request.method, path, headers });
      upstream.on('response', (reply) => {
        response.writeHead(reply.statusCode ?? 502, reply.headers);
        reply.pipe(response);
        reply.on('error', () => response.destroy());
      });
      upstream.on('error', () => {
        if (response.headersSent) return response.destroy();
        response.writeHead(502, { 'Content-Type': 'application/json' });
        response.end(JSON.stringify({ message: 'API proxy could not reach the backend.' }));
      });
      upstream.setTimeout(60_000, () => upstream.destroy());
      response.on('close', () => upstream.destroy());
      request.pipe(upstream);
    };
  };
  return config;
}

module.exports = { withApiProxy };
