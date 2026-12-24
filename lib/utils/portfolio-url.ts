import { getRootDomain } from "./root-domain";

export interface UserWithCustomDomains {
  username?: string | null;
  customDomains?: Array<{
    domain: string;
    status: string;
    isPrimary?: boolean;
  }>;
}

/**
 * Generate primary public portfolio URL following priority:
 * 1. Primary Active Custom Domain (https://rajenmandal.com)
 * 2. Verified Custom Domain (https://rajenmandal.com)
 * 3. Root-domain path (https://myfolio.com/rajen)
 */
export function getPrimaryPortfolioUrl(user: UserWithCustomDomains): string {
  if (!user || !user.username) return "";

  const username = user.username;

  // Check if user has active/verified custom domains
  if (user.customDomains && user.customDomains.length > 0) {
    // 1. Look for primary verified/active custom domain
    const primaryDomain = user.customDomains.find(
      (d) => (d.status === "VERIFIED" || d.status === "ACTIVE") && d.isPrimary
    );
    if (primaryDomain) {
      return `https://${primaryDomain.domain}`;
    }

    // 2. Look for any verified/active custom domain
    const verifiedDomain = user.customDomains.find(
      (d) => d.status === "VERIFIED" || d.status === "ACTIVE"
    );
    if (verifiedDomain) {
      return `https://${verifiedDomain.domain}`;
    }
  }

  // 3. Fallback to the root-domain path
  return getPortfolioUrl(username);
}

/** Generate the canonical root-domain path URL for a user's portfolio. */
export function getPortfolioUrl(username: string): string {
  if (!username) return "";
  const path = getPortfolioPath(username);

  if (typeof window !== "undefined") {
    return `${window.location.origin}${path}`;
  }

  if (process.env.NEXTAUTH_URL) {
    try {
      return `${new URL(process.env.NEXTAUTH_URL).origin}${path}`;
    } catch {
      // Fall through to the configured root domain.
    }
  }

  const protocol = process.env.NEXT_PUBLIC_SITE_PROTOCOL || "https:";
  return `${protocol}//${getRootDomain()}${path}`;
}

/**
 * Generate secondary path URL (e.g. /rajen)
 */
export function getPortfolioPath(username: string): string {
  if (!username) return "/";
  return `/${username.toLowerCase().trim()}`;
}
