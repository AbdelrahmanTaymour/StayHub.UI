import "server-only"

import { cache } from "react"
import { cookies, headers } from "next/headers"
import { getToken } from "next-auth/jwt"

import {
  isTokenExpiringSoon,
  refreshTokenRotation,
} from "@/lib/auth/server/auth-api"
import { ACCESS_TOKEN_HEADER } from "@/lib/auth/shared/access-token"
import { SECURE_COOKIES } from "@/lib/auth/shared/auth.config"

/**
 * Resolves a valid access token for the current server request without writing
 * session cookies during a Server Component render pass.
 */
export const getServerAccessToken = cache(
  async (): Promise<string | undefined> => {
    const forwarded = (await headers()).get(ACCESS_TOKEN_HEADER)
    if (forwarded) return forwarded

    const cookieStore = await cookies()
    const reqLike = {
      headers: new Headers({
        cookie: cookieStore
          .getAll()
          .map(({ name, value }) => `${name}=${value}`)
          .join("; "),
      }),
      cookies: {
        getAll: () => cookieStore.getAll(),
        get: (name: string) => cookieStore.get(name),
      },
    } as Parameters<typeof getToken>[0]["req"]

    const token = await getToken({
      req: reqLike,
      secret: process.env.AUTH_SECRET,
      secureCookie: SECURE_COOKIES,
    })

    if (!token || token.error) {
      return undefined
    }

    if (!isTokenExpiringSoon(token)) {
      return token.accessToken
    }

    const rotated = await refreshTokenRotation(token)
    if (rotated.error || !rotated.accessToken) {
      return undefined
    }

    return rotated.accessToken
  }
)
