'use strict';

const http = require('node:http');
const { randomUUID } = require('node:crypto');

const DEFAULT_PORT = 3000;
const DEFAULT_HOST = '127.0.0.1';

function parseAllowedOrigins(value = '') {
  return new Set(
    value
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean)
  );
}

function sendJson(response, statusCode, payload, requestId, extraHeaders = {}) {
  response.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
    'X-Request-Id': requestId,
    ...extraHeaders
  });
  response.end(JSON.stringify(payload));
}

function createServer(options = {}) {
  const allowedOrigins = options.allowedOrigins || new Set();

  const server = http.createServer((request, response) => {
    const requestId = randomUUID();
    const origin = request.headers.origin;
    const corsHeaders = {};

    if (origin) {
      if (!allowedOrigins.has(origin)) {
        request.resume();
        sendJson(response, 403, { error: 'origin_not_allowed', requestId }, requestId);
        return;
      }
      corsHeaders['Access-Control-Allow-Origin'] = origin;
      corsHeaders.Vary = 'Origin';
    }

    if (request.method === 'OPTIONS') {
      response.writeHead(204, {
        ...corsHeaders,
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Max-Age': '600',
        'X-Request-Id': requestId
      });
      response.end();
      return;
    }

    if (request.method !== 'GET') {
      request.resume();
      sendJson(
        response,
        405,
        { error: 'method_not_allowed', requestId },
        requestId,
        { Allow: 'GET, OPTIONS', ...corsHeaders }
      );
      return;
    }

    let pathname;
    try {
      pathname = new URL(request.url || '/', 'http://localhost').pathname;
    } catch {
      sendJson(response, 400, { error: 'invalid_request', requestId }, requestId, corsHeaders);
      return;
    }

    if (pathname === '/health/live') {
      sendJson(response, 200, { status: 'ok' }, requestId, corsHeaders);
      return;
    }

    if (pathname === '/health/ready') {
      // Add real dependency checks here before using this endpoint for traffic gating.
      sendJson(response, 200, { status: 'ready' }, requestId, corsHeaders);
      return;
    }

    if (pathname === '/api/v1/status') {
      sendJson(
        response,
        200,
        {
          service: 'node-api-starter',
          status: 'ok',
          requestId
        },
        requestId,
        corsHeaders
      );
      return;
    }

    sendJson(response, 404, { error: 'not_found', requestId }, requestId, corsHeaders);
  });

  server.headersTimeout = 10_000;
  server.requestTimeout = 15_000;
  server.keepAliveTimeout = 5_000;

  return server;
}

function readPort(value) {
  if (value === undefined || value === '') return DEFAULT_PORT;
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new Error('PORT must be an integer between 1 and 65535');
  }
  return port;
}

if (require.main === module) {
  try {
    const port = readPort(process.env.PORT);
    const host = process.env.HOST || DEFAULT_HOST;
    const allowedOrigins = parseAllowedOrigins(process.env.CORS_ALLOWED_ORIGINS);
    const server = createServer({ allowedOrigins });

    server.listen(port, host, () => {
      process.stdout.write(
        `${JSON.stringify({ level: 'info', event: 'server_started', host, port })}\n`
      );
    });

    let isClosing = false;
    const shutdown = (signal) => {
      if (isClosing) return;
      isClosing = true;

      process.stdout.write(
        `${JSON.stringify({ level: 'info', event: 'shutdown_started', signal })}\n`
      );

      const forceExit = setTimeout(() => process.exit(1), 10_000);
      forceExit.unref();

      server.close((error) => {
        clearTimeout(forceExit);
        if (error) {
          process.stderr.write(
            `${JSON.stringify({ level: 'error', event: 'shutdown_failed' })}\n`
          );
          process.exitCode = 1;
          return;
        }
        process.exitCode = 0;
      });
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}

module.exports = { createServer, parseAllowedOrigins, readPort };
