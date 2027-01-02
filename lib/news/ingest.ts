import { boardPath } from "@/lib/access"
import { NEWS_BOARD_SLUG } from "@/lib/boards/slugs"
import {
  contentToEditorHtml,
  isBlankContent,
  plainTextFromContent,
  sanitizeRichHtml,
} from "@/lib/content"
import {
  NEWS_CONTENT_MAX,
  NEWS_EXCERPT_MAX,
  NEWS_INGEST_KEY_RE,
  NEWS_TITLE_MAX,
} from "@/lib/news/limits"
import { createServiceClient } from "@/lib/supabase/service"

export {
  NEWS_BODY_MAX_BYTES,
  NEWS_CONTENT_MAX,
  NEWS_EXCERPT_MAX,
  NEWS_INGEST_KEY_RE,
  NEWS_TITLE_MAX,
} from "@/lib/news/limits"

export type NewsIngestInput = {
  title: string
  content: string
  excerpt: string | null
  ingestKey: string | null
}

export type NewsIngestResult =
  | { ok: true; created: boolean; id: string; href: string }
  | { ok: false; status: number; error: string }

function asTrimmedString(value: unknown) {
  return typeof value === "string" ? value.trim() : ""
}

export function parseNewsIngestBody(
  raw: unknown
): { ok: true; data: NewsIngestInput } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, error: "invalid_json" }
  }
  const body = raw as Record<string, unknown>
  const title = plainTextFromContent(asTrimmedString(body.title)).slice(0, NEWS_TITLE_MAX)
  const rawContent = asTrimmedString(body.content)
  if (!title) return { ok: false, error: "title_required" }
  if (!rawContent) return { ok: false, error: "content_required" }
  if (rawContent.length > NEWS_CONTENT_MAX) return { ok: false, error: "content_too_long" }

  const html = sanitizeRichHtml(contentToEditorHtml(rawContent)).trim()
  if (isBlankContent(html)) return { ok: false, error: "content_required" }

  const excerptRaw = asTrimmedString(body.excerpt)
  const excerpt = excerptRaw
    ? plainTextFromContent(excerptRaw).slice(0, NEWS_EXCERPT_MAX) || null
    : plainTextFromContent(html).slice(0, NEWS_EXCERPT_MAX) || null

  const ingestKeyRaw = asTrimmedString(body.ingest_key) || asTrimmedString(body.ingestKey)
  if (ingestKeyRaw && !NEWS_INGEST_KEY_RE.test(ingestKeyRaw)) {
    return { ok: false, error: "invalid_ingest_key" }
  }

  return {
    ok: true,
    data: {
      title,
      content: html,
      excerpt,
      ingestKey: ingestKeyRaw || null,
    },
  }
}

async function resolveOwnerUserId(supabase: ReturnType<typeof createServiceClient>) {
  const pinned = process.env.OWNER_USER_ID?.trim()
  if (pinned) return pinned
  const { data } = await supabase.from("app_owner").select("user_id").limit(1).maybeSingle()
  return data?.user_id ?? null
}

export async function ingestNewsPost(input: NewsIngestInput): Promise<NewsIngestResult> {
  let supabase: ReturnType<typeof createServiceClient>
  try {
    supabase = createServiceClient()
  } catch {
    return { ok: false, status: 503, error: "not_configured" }
  }

  const { data: board, error: boardError } = await supabase
    .from("boards")
    .select("id, slug, is_active, write_role")
    .eq("slug", NEWS_BOARD_SLUG)
    .maybeSingle()
  if (boardError || !board || !board.is_active) {
    return { ok: false, status: 503, error: "news_board_unavailable" }
  }

  if (input.ingestKey) {
    const { data: existing } = await supabase
      .from("board_posts")
      .select("id")
      .eq("board_id", board.id)
      .eq("ingest_key", input.ingestKey)
      .maybeSingle()
    if (existing?.id) {
      return {
        ok: true,
        created: false,
        id: existing.id,
        href: `${boardPath(NEWS_BOARD_SLUG)}/${existing.id}`,
      }
    }
  }

  const ownerId = await resolveOwnerUserId(supabase)
  if (!ownerId) return { ok: false, status: 503, error: "owner_unconfigured" }

  const { data: profile } = await supabase.from("profiles").select("id").eq("id", ownerId).maybeSingle()
  if (!profile?.id) return { ok: false, status: 503, error: "owner_unconfigured" }

  const inserted = await supabase
    .from("board_posts")
    .insert({
      board_id: board.id,
      user_id: ownerId,
      title: input.title,
      excerpt: input.excerpt,
      content: input.content,
      is_published: true,
      ingest_key: input.ingestKey,
    })
    .select("id")
    .maybeSingle()

  if (inserted.error) {
    if (input.ingestKey && /duplicate|unique/i.test(inserted.error.message)) {
      const { data: raced } = await supabase
        .from("board_posts")
        .select("id")
        .eq("board_id", board.id)
        .eq("ingest_key", input.ingestKey)
        .maybeSingle()
      if (raced?.id) {
        return {
          ok: true,
          created: false,
          id: raced.id,
          href: `${boardPath(NEWS_BOARD_SLUG)}/${raced.id}`,
        }
      }
    }
    console.error("[news] ingest failed", inserted.error.message)
    return { ok: false, status: 500, error: "save_failed" }
  }

  const id = inserted.data?.id
  if (!id) return { ok: false, status: 500, error: "save_failed" }
  return { ok: true, created: true, id, href: `${boardPath(NEWS_BOARD_SLUG)}/${id}` }
}
