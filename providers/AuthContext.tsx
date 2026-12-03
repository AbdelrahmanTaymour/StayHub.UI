"use client"

import * as React from "react"
import { usePathname } from "next/navigation"
import { signOut } from "next-auth/react"
import type { Session } from "next-auth"

const AuthContext = React.createContext<Session | null | undefined>(undefined)

function isLoginPath(pathname: string | null): boolean {
  if (!pathname) return false
  return pathname === "/login" || /^\/[^/]+\/login(\/|$)/.test(pathname)
}

export function AuthProvider({
  session,
  children,
}: {
  session: Session | null
  children: React.ReactNode
}) {
  const pathname = usePathname()
  const triggeredRef = React.useRef(false)

  React.useEffect(() => {
    if (isLoginPath(pathname)) {
      triggeredRef.current = false
      return
    }

    if (session?.error === "RefreshAccessTokenError" && !triggeredRef.current) {
      triggeredRef.current = true
      const localePrefix = pathname?.match(/^\/([^/]+)(\/|$)/)?.[1]
      const callbackUrl = localePrefix ? `/${localePrefix}/login` : "/login"
      void signOut({ callbackUrl })
    }
  }, [session?.error, pathname])

  return <AuthContext value={session}>{children}</AuthContext>
}

export function useAuth() {
  const session = React.useContext(AuthContext)

  if (session === undefined) {
    throw new Error("useAuth must be used inside AuthProvider")
  }

  return {
    session,
    status: session ? ("authenticated" as const) : ("unauthenticated" as const),
  }
}
