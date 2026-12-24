import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { compare } from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { UserRole, UserStatus } from "@prisma/client";

const { handlers, auth: nextAuth, signIn, signOut } = NextAuth({
  trustHost: true,
  providers: [
    Credentials({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) {
          return null;
        }

        const email = String(credentials.email).toLowerCase().trim();
        const password = String(credentials.password);

        try {
          const user = await prisma.user.findUnique({
            where: { email },
          });

          if (!user || !user.password) {
            return null;
          }

          // Check account status
          if (user.status === UserStatus.SUSPENDED) {
            console.warn(`Blocked login attempt for suspended user: ${user.email}`);
            return null;
          }

          const isPasswordValid = await compare(password, user.password);
          if (!isPasswordValid) {
            return null;
          }

          return {
            id: user.id,
            email: user.email,
            name: user.name || user.username || undefined,
            username: user.username || undefined,
            role: user.role,
            status: user.status,
          };
        } catch (error) {
          console.error("Auth authorize error:", error);
          return null;
        }
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user, trigger, session }) {
      if (user) {
        token.id = user.id;
        token.username = (user as { username?: string }).username;
        token.role = (user as { role?: UserRole }).role;
        token.status = (user as { status?: UserStatus }).status;
      }
      if (trigger === "update" && session?.username) {
        token.username = session.username;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user && token) {
        session.user.id = token.id as string;
        session.user.username = token.username as string;
        session.user.role = token.role as UserRole;
        session.user.status = token.status as UserStatus;
      }
      return session;
    },
  },
  pages: {
    signIn: "/login",
  },
  session: {
    strategy: "jwt",
  },
  secret: process.env.AUTH_SECRET,
});

export { handlers, signIn, signOut };

/**
 * Auth.js validates the JWT signature, but JWT claims can outlive an account
 * suspension. Re-check the current account on every server-side session read
 * so protected pages and API handlers immediately reject suspended users.
 */
export async function auth() {
  const session = await nextAuth();

  if (!session?.user?.id) {
    return null;
  }

  const currentUser = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      username: true,
      role: true,
      status: true,
    },
  });

  if (!currentUser || currentUser.status === UserStatus.SUSPENDED) {
    return null;
  }

  return {
    ...session,
    user: {
      ...session.user,
      username: currentUser.username || undefined,
      role: currentUser.role,
      status: currentUser.status,
    },
  };
}
