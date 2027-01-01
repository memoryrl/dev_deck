import { clientIpFromHeaders } from "@/lib/comments/ip"
import { resolveSteamHeaderUrl } from "@/lib/steam/store"
import { checkRateLimit } from "@/lib/uploads/rate-limit"
import { NextResponse } from "next/server"

export async function GET(_request: Request, props: { params: Promise<{ appid: string }> }) {
  const params = await props.params;
  const appId = Number(params.appid)
  if (!Number.isInteger(appId) || appId <= 0 || appId > 0xffffffff) {
    return NextResponse.json({ url: null }, { status: 400 })
  }

  // 상점 조회를 부르는 공개 경로라 IP당 횟수를 제한한다
  const ip = await clientIpFromHeaders()
  if (!checkRateLimit(`steam-cover:${ip}`, 60, 60 * 1000)) {
    return NextResponse.json({ url: null }, { status: 429, headers: { "Retry-After": "60" } })
  }

  try {
    const url = await resolveSteamHeaderUrl(appId)
    return NextResponse.json({ url })
  } catch {
    return NextResponse.json({ url: null }, { status: 502 })
  }
}
