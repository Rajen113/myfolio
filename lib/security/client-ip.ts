import { isIP } from "node:net";

/**
 * Returns the client address supplied by the trusted reverse proxy.
 * Nginx overwrites both headers, so caller-controlled forwarding chains are
 * never accepted directly from the internet.
 */
export function getClientIp(request: { headers: Headers }): string {
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp && isIP(realIp)) {
    return realIp;
  }

  const forwardedIps = request.headers
    .get("x-forwarded-for")
    ?.split(",")
    .map((value) => value.trim())
    .filter((value) => isIP(value));

  return forwardedIps?.at(-1) || "unknown-ip";
}
