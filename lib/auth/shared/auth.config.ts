import type { NextAuthConfig } from "next-auth"

const isHttps =
  process.env.AUTH_URL?.startsWith("https://") ||
  process.env.NEXTAUTH_URL?.startsWith("https://") ||
  process.env.NODE_ENV === "production"

export const SECURE_COOKIES = Boolean(isHttps)

export const SESSION_COOKIE_NAME = SECURE_COOKIES
  ? "__Secure-authjs.session-token"
  : "authjs.session-token"

export const authConfig = {
  // Route protection and redirects live in proxy.ts and requireSession().
  pages: { signIn: "/login" },
  session: { strategy: "jwt" },
  providers: [],
} satisfies NextAuthConfig
