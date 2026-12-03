import "server-only"

import NextAuth from "next-auth"
import Credentials from "next-auth/providers/credentials"
import type { JWT } from "next-auth/jwt"
import { ZodError } from "zod"

import { TOKEN_EXPIRY_SKEW_MS } from "../shared/access-token"
import { authConfig } from "../shared/auth.config"
import { credentialsSchema } from "../shared/credentials-schema"
import { decodeAccessToken } from "../shared/decode-jwt"
import {
  AuthRequestError,
  exchangeOAuthCode,
  getLoggedInUser,
  login,
  refreshAccessToken,
} from "@/features/auth/api/auth.server"

const REFRESH_SUCCESS_CACHE_MS = 5_000

const recentRefreshes = new Map<
  string,
  { promise: Promise<JWT>; expiresAt: number }
>()

export const {
  handlers: { GET, POST },
  signIn,
  signOut,
  auth,
} = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: { email: {}, password: {} },
      async authorize(credentials) {
        try {
          const { email, password } =
            await credentialsSchema.parseAsync(credentials)

          const res = await login({ email, password })
          if (!res.accessToken || !res.refreshToken || !res.expiresInSeconds) {
            return null
          }

          const payload = decodeAccessToken(res.accessToken)
          const me = await getLoggedInUser(res.accessToken)
          const role =
            me.role === "Admin" || me.role === "Guest" ? me.role : "Guest"

          return {
            id: me.id,
            email: payload.email,
            role,
            fullName: `${me.firstName} ${me.lastName}`,
            avatarUrl: me.avatarUrl,
            accessToken: res.accessToken,
            refreshToken: res.refreshToken,
            idToken: res.idToken ?? "",
            accessTokenExpires: Date.now() + res.expiresInSeconds * 1000,
          }
        } catch (error) {
          if (error instanceof AuthRequestError && error.status >= 500) {
            console.error("[auth] backend unavailable during sign-in", {
              status: error.status,
            })
          }
          if (
            !(error instanceof ZodError) &&
            !(error instanceof AuthRequestError)
          ) {
            console.error("[auth] unexpected sign-in error", error)
          }
          return null
        }
      },
    }),

    Credentials({
      id: "oauth-code",
      name: "oauth-code",
      credentials: { code: {}, redirectUri: {} },
      async authorize(credentials) {
        try {
          const code = credentials?.code as string | undefined
          const redirectUri = credentials?.redirectUri as string | undefined
          if (!code || !redirectUri) {
            console.error("[auth] oauth-code missing code or redirectUri", {
              code,
              redirectUri,
            })
            return null
          }

          const res = await exchangeOAuthCode({ code, redirectUri })
          if (!res.accessToken || !res.refreshToken || !res.expiresInSeconds) {
            return null
          }

          const payload = decodeAccessToken(res.accessToken)
          const me = await getLoggedInUser(res.accessToken)
          const role =
            me.role === "Admin" || me.role === "Guest" ? me.role : "Guest"

          return {
            id: me.id,
            email: payload.email,
            role,
            fullName: `${me.firstName} ${me.lastName}`,
            avatarUrl: me.avatarUrl,
            accessToken: res.accessToken,
            refreshToken: res.refreshToken,
            idToken: res.idToken ?? "",
            accessTokenExpires: Date.now() + res.expiresInSeconds * 1000,
          }
        } catch (error) {
          console.error("[auth] oauth-code exchange failed:", error)
          return null
        }
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        return {
          ...token,
          id: user.id,
          role: user.role,
          avatarUrl: user.avatarUrl,
          accessToken: user.accessToken,
          refreshToken: user.refreshToken,
          idToken: user.idToken,
          accessTokenExpires: user.accessTokenExpires,
          error: undefined,
        }
      }

      if (token.error) {
        return token
      }

      const expiresAt = Number(token.accessTokenExpires ?? 0)
      if (Date.now() < expiresAt - TOKEN_EXPIRY_SKEW_MS) {
        return token
      }

      return refreshTokenRotation(token)
    },

    async session({ session, token }) {
      session.error = token.error
      if (session.user) {
        session.user.id = (token.id as string) || (token.sub as string)
        session.user.role = token.role
        session.user.avatarUrl = token.avatarUrl
      }
      return session
    },
  },
})

export function isTokenExpiringSoon(token: JWT): boolean {
  const expiresAt = Number(token.accessTokenExpires ?? 0)
  return Date.now() >= expiresAt - TOKEN_EXPIRY_SKEW_MS
}

export function refreshTokenRotation(token: JWT): Promise<JWT> {
  const now = Date.now()

  for (const [key, entry] of recentRefreshes) {
    if (entry.expiresAt <= now) {
      recentRefreshes.delete(key)
    }
  }

  const refreshKey =
    typeof token.refreshToken === "string" && token.refreshToken.length > 0
      ? token.refreshToken
      : String(token.sub ?? "")

  if (refreshKey) {
    const cached = recentRefreshes.get(refreshKey)
    if (cached && cached.expiresAt > now) {
      return cached.promise
    }
  }

  const promise = performRefresh(token).then((result) => {
    if (result.error) {
      if (refreshKey) {
        recentRefreshes.delete(refreshKey)
      }
      return result
    }

    if (refreshKey) {
      recentRefreshes.set(refreshKey, {
        promise: Promise.resolve(result),
        expiresAt: Date.now() + REFRESH_SUCCESS_CACHE_MS,
      })
    }

    return result
  })

  if (refreshKey) {
    recentRefreshes.set(refreshKey, {
      promise,
      expiresAt: now + REFRESH_SUCCESS_CACHE_MS,
    })
  }

  return promise
}

async function performRefresh(token: JWT): Promise<JWT> {
  if (!token.refreshToken) {
    return { ...token, error: "RefreshAccessTokenError" }
  }

  try {
    const res = await refreshAccessToken({
      refreshToken: token.refreshToken,
    })

    if (!res.accessToken || !res.refreshToken || !res.expiresInSeconds) {
      throw new Error("Incomplete refresh response")
    }

    return {
      ...token,
      accessToken: res.accessToken,
      refreshToken: res.refreshToken,
      accessTokenExpires: Date.now() + res.expiresInSeconds * 1000,
      error: undefined,
    }
  } catch (error) {
    console.error(
      "[auth] token refresh failed",
      error instanceof AuthRequestError ? { status: error.status } : undefined
    )
    return { ...token, error: "RefreshAccessTokenError" }
  }
}
