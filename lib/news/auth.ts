import { createHash, timingSafeEqual } from "node:crypto"

const MIN_KEY_LENGTH = 32

export function newsIngestSecret() {
  return process.env.NEWS_INGEST_API_KEY?.trim() ?? ""
}

export function newsIngestConfigured() {
  return newsIngestSecret().length >= MIN_KEY_LENGTH
}

function digest(value: string) {
  return createHash("sha256").update(value).digest()
}

/** 길이가 달라도 해시 비교로 맞춰, 시크릿 길이 추측을 어렵게 한다. */
export function newsIngestAuthorized(token: string) {
  const secret = newsIngestSecret()
  if (!newsIngestConfigured() || !token) return false
  return timingSafeEqual(digest(token), digest(secret))
}

export function bearerToken(header: string | null) {
  const value = header?.trim() ?? ""
  if (!value.toLowerCase().startsWith("bearer ")) return ""
  return value.slice(7).trim()
}
