"use client"

import * as React from "react"
import { signIn } from "next-auth/react"
import { useRouter, useSearchParams } from "next/navigation"

function AuthCallbackContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [signInError, setSignInError] = React.useState<string | null>(null)
  const exchangedCodeRef = React.useRef<string | null>(null)

  const oauthError = searchParams.get("error")
  const errorDescription = searchParams.get("error_description")
  const code = searchParams.get("code")

  const queryError = oauthError
    ? (errorDescription ?? oauthError)
    : !code
      ? "Missing authorization code"
      : null

  React.useEffect(() => {
    if (queryError || !code) return
    if (exchangedCodeRef.current === code) return
    exchangedCodeRef.current = code

    const redirectUri = `${window.location.origin}/auth/callback`

    signIn("oauth-code", { code, redirectUri, redirect: false })
      .then((res) => {
        if (!res?.ok || res.error) {
          exchangedCodeRef.current = null
          setSignInError("Google sign-in failed")
          return
        }
        router.replace("/")
        router.refresh()
      })
      .catch(() => {
        exchangedCodeRef.current = null
        setSignInError("Google sign-in failed")
      })
  }, [code, queryError, router])

  const displayError = queryError ?? signInError

  if (displayError) {
    return <p className="text-center text-destructive">{displayError}</p>
  }

  return <p className="text-center text-foreground">Signing you in…</p>
}

export default function AuthCallbackPage() {
  return (
    <React.Suspense
      fallback={<p className="text-center text-foreground">Signing you in…</p>}
    >
      <AuthCallbackContent />
    </React.Suspense>
  )
}
