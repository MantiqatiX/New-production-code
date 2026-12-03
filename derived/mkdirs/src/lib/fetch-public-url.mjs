import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const DEFAULT_MAX_BYTES = 2 * 1024 * 1024;
const DEFAULT_TIMEOUT_MS = 8_000;
const MAX_REDIRECTS = 3;

export class PublicFetchError extends Error {
  constructor(message) {
    super(message);
    this.name = "PublicFetchError";
  }
}

function isBlockedIpv4(address) {
  const octets = address.split(".").map(Number);
  if (
    octets.length !== 4 ||
    octets.some((part) => !Number.isInteger(part) || part < 0 || part > 255)
  ) {
    return true;
  }
  const [a, b, c] = octets;

  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && (b === 0 || b === 168)) ||
    (a === 192 && b === 0 && c === 2) ||
    (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
    (a === 203 && b === 0 && c === 113)
  );
}

function isBlockedIpv6(address) {
  const value = address.toLowerCase().split("%")[0];
  // Disallow unspecified, loopback, IPv4-mapped, unique-local, link-local
  // and multicast addresses. This intentionally fails closed for mapped IPv4.
  return (
    value === "::" ||
    value === "::1" ||
    value.startsWith("::ffff:") ||
    value.startsWith("64:ff9b:") ||
    value.startsWith("2001:db8:") ||
    value.startsWith("2002:") ||
    /^f[cd]/.test(value) ||
    /^fe[89ab]/.test(value) ||
    value.startsWith("ff")
  );
}

export function isPublicIpAddress(address) {
  const family = isIP(address);
  if (family === 4) return !isBlockedIpv4(address);
  if (family === 6) return !isBlockedIpv6(address);
  return false;
}

export function normalizePublicHttpsUrl(input) {
  let url;
  try {
    url = new URL(input);
  } catch {
    throw new PublicFetchError("URL is invalid");
  }

  const hostname = url.hostname.toLowerCase().replace(/\.$/, "");
  if (
    url.protocol !== "https:" ||
    !hostname ||
    url.username ||
    url.password ||
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    hostname.endsWith(".test")
  ) {
    throw new PublicFetchError("Only public HTTPS URLs are allowed");
  }

  if (isIP(hostname) && !isPublicIpAddress(hostname)) {
    throw new PublicFetchError("Private or reserved network addresses are blocked");
  }

  url.hash = "";
  return url;
}

async function assertPublicDestination(hostname) {
  const literalFamily = isIP(hostname);
  if (literalFamily) {
    if (!isPublicIpAddress(hostname)) {
      throw new PublicFetchError("Private or reserved network addresses are blocked");
    }
    return;
  }

  let addresses;
  try {
    addresses = await lookup(hostname, { all: true, verbatim: true });
  } catch {
    throw new PublicFetchError("Unable to resolve the public host");
  }

  // Fail closed if any DNS answer is private/reserved. This reduces DNS-based
  // SSRF exposure; production deployment should additionally use an egress
  // firewall because DNS can change between lookup and connection.
  if (
    !addresses.length ||
    addresses.some((entry) => !isPublicIpAddress(entry.address))
  ) {
    throw new PublicFetchError("The host resolves to a private or reserved address");
  }
}

async function readBoundedBody(response, maxBytes) {
  const declaredLength = Number(response.headers.get("content-length") ?? "0");
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    await response.body?.cancel();
    throw new PublicFetchError("Remote response exceeds the allowed size");
  }

  if (!response.body) {
    throw new PublicFetchError("Remote response has no body");
  }

  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new PublicFetchError("Remote response exceeds the allowed size");
      }
      chunks.push(Buffer.from(value));
    }
  } finally {
    reader.releaseLock();
  }

  return Buffer.concat(chunks, total);
}

/**
 * Fetch a public HTTPS resource with bounded redirects, response size, content
 * types and timeout. User-controlled destinations are revalidated per redirect.
 */
export async function fetchPublicUrl(input, options = {}) {
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const allowedContentTypes = options.allowedContentTypes ?? [];
  let target = normalizePublicHttpsUrl(input);

  for (let redirectCount = 0; redirectCount <= MAX_REDIRECTS; redirectCount += 1) {
    await assertPublicDestination(target.hostname);

    let response;
    try {
      response = await fetch(target, {
        method: "GET",
        redirect: "manual",
        signal: AbortSignal.timeout(timeoutMs),
        headers: {
          "User-Agent": "Mkdirs-Website-Analyzer/1.0",
          Accept: allowedContentTypes.length
            ? allowedContentTypes.join(", ")
            : "text/html,application/xhtml+xml",
        },
      });
    } catch (error) {
      if (error instanceof PublicFetchError) throw error;
      throw new PublicFetchError("Unable to fetch the remote resource");
    }

    if (REDIRECT_STATUSES.has(response.status)) {
      const location = response.headers.get("location");
      await response.body?.cancel();
      if (!location || redirectCount === MAX_REDIRECTS) {
        throw new PublicFetchError("Remote redirect limit exceeded");
      }
      target = normalizePublicHttpsUrl(new URL(location, target).toString());
      continue;
    }

    if (!response.ok) {
      await response.body?.cancel();
      throw new PublicFetchError(`Remote server returned HTTP ${response.status}`);
    }

    const contentType = (response.headers.get("content-type") ?? "")
      .split(";")[0]
      .trim()
      .toLowerCase();

    if (
      allowedContentTypes.length &&
      !allowedContentTypes.some((allowed) => contentType === allowed)
    ) {
      await response.body?.cancel();
      throw new PublicFetchError("Remote content type is not allowed");
    }

    const body = await readBoundedBody(response, maxBytes);
    return {
      url: target.toString(),
      contentType,
      body,
    };
  }

  throw new PublicFetchError("Remote redirect limit exceeded");
}

export function detectSupportedImageType(bytes) {
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return "image/jpeg";
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }
  if (
    bytes.length >= 12 &&
    bytes.toString("ascii", 0, 4) === "RIFF" &&
    bytes.toString("ascii", 8, 12) === "WEBP"
  ) {
    return "image/webp";
  }
  if (
    bytes.length >= 12 &&
    bytes.toString("ascii", 4, 8) === "ftyp" &&
    ["avif", "avis"].includes(bytes.toString("ascii", 8, 12))
  ) {
    return "image/avif";
  }
  return null;
}
