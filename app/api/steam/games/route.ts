import { clientIpFromHeaders } from "@/lib/comments/ip"
import { fetchOwnedGames } from "@/lib/steam/client"
import { checkRateLimit } from "@/lib/uploads/rate-limit"
import { NextResponse } from "next/server"

export async function GET() {
  // Steam API를 부르는 공개 경로라 IP당 횟수를 제한한다
  const ip = await clientIpFromHeaders()
  if (!checkRateLimit(`steam-games:${ip}`, 30, 60 * 1000)) {
    return NextResponse.json({ error: "요청이 너무 잦습니다. 잠시 후 다시 시도해주세요." }, { status: 429, headers: { "Retry-After": "60" } })
  }

  if (!process.env.STEAM_API_KEY || !process.env.STEAM_ID) {
    return NextResponse.json({ error: "Steam is not configured" }, { status: 500 })
  }

  try {
    const data = await fetchOwnedGames()
    return NextResponse.json(data)
  } catch {
    return NextResponse.json({ error: "Steam 응답이 실패했습니다." }, { status: 502 })
  }
}
