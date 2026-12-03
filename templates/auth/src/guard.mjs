function sendJson(response, statusCode, payload, extraHeaders = {}) {
  response.writeHead(statusCode, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    ...extraHeaders,
  });
  response.end(JSON.stringify(payload));
}

function readBearerToken(header) {
  if (typeof header !== "string" || header.length > 8_300) return null;
  const match = /^Bearer\s+([^\s,]+)$/i.exec(header.trim());
  if (!match || match[1].length > 8_192) return null;
  return match[1];
}

/**
 * Server-side authorization guard.
 *
 * verifySession(token) must use the selected provider's maintained SDK to verify
 * signature, issuer, audience, expiry and revocation and return a stable userId.
 * authorizeResource must check ownership/tenant/permission against trusted data.
 * Browser-supplied role claims and identity headers are intentionally ignored.
 */
export function createAuthGuard({ verifySession, authorizeResource, getResourceId, action }) {
  if (typeof verifySession !== "function" || typeof authorizeResource !== "function" ||
      typeof getResourceId !== "function" || typeof action !== "string" || action.length === 0) {
    throw new TypeError("verifySession, authorizeResource, getResourceId and action are required");
  }

  return async function authGuard(request, response, next) {
    const token = readBearerToken(request.headers?.authorization);
    if (!token) {
      sendJson(response, 401, { error: "authentication_required" }, {
        "www-authenticate": "Bearer",
      });
      return;
    }

    let session;
    try {
      session = await verifySession(token);
    } catch {
      sendJson(response, 503, { error: "authentication_service_unavailable" });
      return;
    }
    if (!session || typeof session.userId !== "string" || session.userId.length === 0) {
      sendJson(response, 401, { error: "invalid_session" }, {
        "www-authenticate": "Bearer",
      });
      return;
    }

    let resourceId;
    try {
      resourceId = await getResourceId(request);
    } catch {
      sendJson(response, 400, { error: "invalid_resource" });
      return;
    }
    if (typeof resourceId !== "string" || resourceId.length === 0 || resourceId.length > 200) {
      sendJson(response, 400, { error: "invalid_resource" });
      return;
    }

    let allowed;
    try {
      allowed = await authorizeResource({
        userId: session.userId,
        resourceId,
        action,
      });
    } catch {
      sendJson(response, 503, { error: "authorization_service_unavailable" });
      return;
    }
    if (allowed !== true) {
      sendJson(response, 403, { error: "forbidden" });
      return;
    }

    request.auth = Object.freeze({ userId: session.userId });
    return next();
  };
}
