import "server-only"

import { cache } from "react"
import { cookies, headers } from "next/headers"
import { encode, getToken, type JWT } from "next-auth/jwt"

import {
  isTokenExpiringSoon,
  refreshTokenRotation,
} from "@/lib/auth/server/auth-api"
import { ACCESS_TOKEN_HEADER } from "@/lib/auth/shared/access-token"
import {
  SECURE_COOKIES,
  SESSION_COOKIE_NAME,
} from "@/lib/auth/shared/auth.config"

// Auth.js splits JWT session cookies past this byte length.
const CHUNK_SIZE = 3933

async function writeSessionCookie(token: JWT): Promise<void> {
  const cookieStore = await cookies()
  const secret = process.env.AUTH_SECRET
  if (!secret) return

  const encoded = await encode({
    token,
    secret,
    salt: SESSION_COOKIE_NAME,
  })

  cookieStore.delete(SESSION_COOKIE_NAME)
  for (const existing of cookieStore.getAll()) {
    if (existing.name.startsWith(`${SESSION_COOKIE_NAME}.`)) {
      cookieStore.delete(existing.name)
    }
  }

  const cookieOptions = {
    httpOnly: true,
    secure: SECURE_COOKIES,
    sameSite: "lax" as const,
    path: "/",
  }

  if (encoded.length <= CHUNK_SIZE) {
    cookieStore.set(SESSION_COOKIE_NAME, encoded, cookieOptions)
    return
  }

  const totalChunks = Math.ceil(encoded.length / CHUNK_SIZE)
  for (let i = 0; i < totalChunks; i++) {
    cookieStore.set(
      `${SESSION_COOKIE_NAME}.${i}`,
      encoded.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE),
      cookieOptions
    )
  }
}

/**
 * Resolves a valid access token for the current server request, rotating the
 * Keycloak refresh token if needed and deduplicating within a single render pass.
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

    if (rotated !== token) {
      try {
        await writeSessionCookie(rotated)
      } catch {
        // Safe to ignore if called during a render phase where response headers are immutable;
        // the rotated token is still returned for this request.
      }
    }

    return rotated.accessToken
  }
)
