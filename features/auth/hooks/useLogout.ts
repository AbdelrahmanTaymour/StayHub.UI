"use client"

import * as React from "react"
import { useQueryClient } from "@tanstack/react-query"
import { signOut } from "next-auth/react"

export function useLogout() {
  const queryClient = useQueryClient()
  const [isPending, setIsPending] = React.useState(false)

  async function logout() {
    try {
      setIsPending(true)
      queryClient.clear()

      const idTokenRes = await fetch("/api/auth/id-token").then((r) => r.json())

      await fetch("/api/auth/custom-logout", { method: "POST" }).catch(() => {})
      await signOut({ redirect: false })

      const params = new URLSearchParams({
        client_id: process.env.NEXT_PUBLIC_KEYCLOAK_AUTH_CLIENT_ID!,
        post_logout_redirect_uri: window.location.origin,
      })
      if (idTokenRes.idToken) {
        params.set("id_token_hint", idTokenRes.idToken)
      }

      window.location.href = `${process.env.NEXT_PUBLIC_KEYCLOAK_ISSUER}/protocol/openid-connect/logout?${params.toString()}`
    } finally {
      setIsPending(false)
    }
  }

  return { logout, isPending }
}
