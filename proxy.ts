import NextAuth from "next-auth"
import createMiddleware from "next-intl/middleware"
import { NextResponse } from "next/server"

import { routing } from "@/i18n/routing"
import { authConfig } from "@/lib/auth/shared/auth.config"
import {
  getLocale,
  isProtectedPath,
  stripLocale,
} from "@/lib/auth/shared/protected-routes"

const { auth } = NextAuth(authConfig)
const intlMiddleware = createMiddleware(routing)

export default auth((req) => {
  const { pathname, search, origin } = req.nextUrl

  // Let next-intl handle locale redirects/rewrites first so locale paths resolve cleanly.
  const intlResponse = intlMiddleware(req)

  if (isProtectedPath(pathname) && (!req.auth || req.auth.error)) {
    const loginUrl = new URL(`/${getLocale(pathname)}/login`, origin)
    loginUrl.searchParams.set("from", `${stripLocale(pathname)}${search}`)
    return NextResponse.redirect(loginUrl)
  }

  return intlResponse
})

export const config = {
  matcher: ["/((?!api|trpc|_next|_vercel|.*\\..*).*)"],
}
