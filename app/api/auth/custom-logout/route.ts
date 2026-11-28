import { NextRequest, NextResponse } from "next/server"
import { getToken } from "next-auth/jwt"
import { logoutUser } from "@/features/auth/api/auth.server"

export async function POST(request: NextRequest) {
  const token = await getToken({
    req: request,
    secret: process.env.AUTH_SECRET,
  })

  if (token?.accessToken && token?.refreshToken) {
    try {
      await logoutUser(token.accessToken as string, {
        refreshToken: token.refreshToken as string,
      })
    } catch {
      // Best-effort - a failed revocation shouldn't block the user from signing out locally.
    }
  }

  return NextResponse.json({ ok: true })
}
