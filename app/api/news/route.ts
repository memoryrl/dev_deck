import { revalidatePath } from "next/cache"
import { NextRequest, NextResponse } from "next/server"
import { clientIpFromHeaders } from "@/lib/comments/ip"
import { bearerToken, newsIngestAuthorized, newsIngestConfigured } from "@/lib/news/auth"
import { ingestNewsPost, parseNewsIngestBody } from "@/lib/news/ingest"
import { NEWS_BODY_MAX_BYTES, NEWS_INGEST_KEY_RE } from "@/lib/news/limits"
import { checkRateLimitPersistent } from "@/lib/uploads/rate-limit"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

const NO_STORE = { "Cache-Control": "no-store" }

function json(body: unknown, status: number) {
  return NextResponse.json(body, { status, headers: NO_STORE })
}

/**
 * Muse AI 등 외부 시스템이 뉴스 게시판에 글을 등록한다.
 * 등록만 가능하고, 수정·삭제는 이 API로 할 수 없다.
 * Authorization: Bearer NEWS_INGEST_API_KEY
 */
export async function POST(request: NextRequest) {
  const ip = await clientIpFromHeaders()

  if (!newsIngestConfigured()) {
    return json({ error: "not_configured" }, 503)
  }

  const token = bearerToken(request.headers.get("authorization"))
  if (!newsIngestAuthorized(token)) {
    const allowed = await checkRateLimitPersistent(`news-ingest-fail:${ip}`, 20, 15 * 60 * 1000)
    if (!allowed) return json({ error: "rate_limited" }, 429)
    return json({ error: "unauthorized" }, 401)
  }

  const allowedIp = await checkRateLimitPersistent(`news-ingest:${ip}`, 30, 60 * 60 * 1000)
  const allowedGlobal = await checkRateLimitPersistent("news-ingest-global", 60, 60 * 60 * 1000)
  if (!allowedIp || !allowedGlobal) return json({ error: "rate_limited" }, 429)

  const contentType = request.headers.get("content-type") ?? ""
  if (!contentType.toLowerCase().includes("application/json")) {
    return json({ error: "unsupported_media_type" }, 415)
  }

  const rawText = await request.text()
  if (rawText.length > NEWS_BODY_MAX_BYTES) {
    return json({ error: "payload_too_large" }, 413)
  }

  let parsedJson: unknown
  try {
    parsedJson = rawText ? JSON.parse(rawText) : null
  } catch {
    return json({ error: "invalid_json" }, 400)
  }

  const parsed = parseNewsIngestBody(parsedJson)
  if (!parsed.ok) return json({ error: parsed.error }, 400)

  const headerKey = request.headers.get("idempotency-key")?.trim() ?? ""
  if (headerKey) {
    if (!NEWS_INGEST_KEY_RE.test(headerKey)) return json({ error: "invalid_ingest_key" }, 400)
    if (!parsed.data.ingestKey) parsed.data.ingestKey = headerKey
  }

  const result = await ingestNewsPost(parsed.data)
  if (!result.ok) return json({ error: result.error }, result.status)

  revalidatePath("/b/news")
  revalidatePath("/")
  return json(
    { id: result.id, href: result.href, created: result.created },
    result.created ? 201 : 200
  )
}

export async function GET() {
  return json({ error: "method_not_allowed" }, 405)
}

export async function PUT() {
  return json({ error: "method_not_allowed" }, 405)
}

export async function PATCH() {
  return json({ error: "method_not_allowed" }, 405)
}

export async function DELETE() {
  return json({ error: "method_not_allowed" }, 405)
}
