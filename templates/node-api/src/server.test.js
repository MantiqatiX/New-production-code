'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createServer, parseAllowedOrigins, readPort } = require('./server');

test('environment helpers validate and normalize configuration', () => {
  assert.equal(readPort(undefined), 3000);
  assert.equal(readPort('8080'), 8080);
  assert.throws(() => readPort('70000'), /PORT must be an integer/);
  assert.deepEqual(
    [...parseAllowedOrigins('https://app.example.com, https://admin.example.com')],
    ['https://app.example.com', 'https://admin.example.com']
  );
});

test('HTTP server exposes health and status routes with safe defaults', async (t) => {
  const server = createServer({
    allowedOrigins: new Set(['https://app.example.com'])
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));

  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;

  const live = await fetch(`${baseUrl}/health/live`);
  assert.equal(live.status, 200);
  assert.deepEqual(await live.json(), { status: 'ok' });
  assert.equal(live.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(live.headers.get('cache-control'), 'no-store');
  assert.ok(live.headers.get('x-request-id'));

  const status = await fetch(`${baseUrl}/api/v1/status`, {
    headers: { Origin: 'https://app.example.com' }
  });
  assert.equal(status.status, 200);
  assert.equal(status.headers.get('access-control-allow-origin'), 'https://app.example.com');

  const deniedOrigin = await fetch(`${baseUrl}/api/v1/status`, {
    headers: { Origin: 'https://untrusted.example' }
  });
  assert.equal(deniedOrigin.status, 403);

  const missing = await fetch(`${baseUrl}/does-not-exist`);
  assert.equal(missing.status, 404);

  const wrongMethod = await fetch(`${baseUrl}/api/v1/status`, { method: 'POST' });
  assert.equal(wrongMethod.status, 405);
  assert.equal(wrongMethod.headers.get('allow'), 'GET, OPTIONS');

  const preflight = await fetch(`${baseUrl}/api/v1/status`, {
    method: 'OPTIONS',
    headers: {
      Origin: 'https://app.example.com',
      'Access-Control-Request-Method': 'GET'
    }
  });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), 'https://app.example.com');
});
