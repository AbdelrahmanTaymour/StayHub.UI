"use client"

import createClient from "openapi-fetch"
import { getSession } from "next-auth/react"

import type { paths } from "@/lib/api/generated/api"

const AUTH_REASON_HEADER = "x-auth-reason"

let activeRefreshPromise: Promise<
  Awaited<ReturnType<typeof getSession>>
> | null = null

// Ensures any given Request object is retried at most once.
const retriedRequests = new WeakMap<Request, boolean>()

async function refreshSessionOnce() {
  if (!activeRefreshPromise) {
    activeRefreshPromise = getSession().finally(() => {
      activeRefreshPromise = null
    })
  }
  return activeRefreshPromise
}

/**
 * If the proxy reports an expired token, deduplicates a NextAuth session refresh
 * so the session route writes the new cookie, then retries the request once.
 */
async function fetchWithSessionRefresh(request: Request): Promise<Response> {
  const canRetry = !retriedRequests.get(request)
  const retryClone = canRetry ? request.clone() : null

  const response = await fetch(request)

  if (
    !canRetry ||
    !retryClone ||
    response.status !== 401 ||
    response.headers.get(AUTH_REASON_HEADER) !== "token_expired"
  ) {
    return response
  }

  retriedRequests.set(request, true)

  const session = await refreshSessionOnce()
  if (!session || session.error) {
    return response
  }

  return fetch(retryClone)
}

export const apiClientBrowser = createClient<paths>({
  baseUrl: "/api/proxy",
  fetch: fetchWithSessionRefresh,
})
