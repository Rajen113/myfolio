import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";
import { getRootDomain } from "@/lib/utils/root-domain";

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const hostname = (req.headers.get("host") || req.nextUrl.hostname)
    .toLowerCase()
    .split(":")[0];

  const isVercelHost =
    hostname.endsWith(".vercel.app") || hostname === "vercel.app";

  const rootDomain = getRootDomain();
  const appHostname = (() => {
    try {
      return new URL(process.env.NEXTAUTH_URL || "").hostname
        .toLowerCase()
        .trim();
    } catch {
      return "";
    }
  })();

  const isIpAddress = /^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname);
  const isRootDomain =
    hostname === rootDomain ||
    hostname === `www.${rootDomain}` ||
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === appHostname ||
    isIpAddress ||
    isVercelHost;

  // Custom domains resolve through the existing /[username] route by using
  // the hostname as its lookup key. Unknown hosts naturally return 404.
  if (
    !isRootDomain &&
    !pathname.startsWith("/_next") &&
    !pathname.startsWith("/api") &&
    !pathname.includes(".")
  ) {
    const url = req.nextUrl.clone();
    url.pathname = `/${hostname}${pathname === "/" ? "" : pathname}`;
    return NextResponse.rewrite(url);
  }

  const token = await getToken({
    req,
    secret: process.env.AUTH_SECRET,
  });

  if (
    pathname.startsWith("/dashboard") ||
    pathname.startsWith("/admin") ||
    pathname.startsWith("/username")
  ) {
    if (!token) {
      const loginUrl = new URL(
        `/login?callbackUrl=${encodeURIComponent(pathname)}`,
        req.url
      );
      return NextResponse.redirect(loginUrl);
    }
  }

  if ((pathname === "/login" || pathname === "/signup") && token) {
    return NextResponse.redirect(new URL("/dashboard", req.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
