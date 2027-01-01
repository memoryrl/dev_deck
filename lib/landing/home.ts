import { countPublicCareerPosts, findPublicCareerHref, listPublicCareerPosts } from "@/lib/career/public"
import { countPublicPrompts, getPublicPromptById, listPublicPrompts } from "@/lib/prompts/public"
import { fetchOwnedGames } from "@/lib/steam/client"
import { countPublicGameReviews, listLatestPublicGameReviews } from "@/lib/steam/reviews"
import { plainTextFromContent } from "@/lib/content"
import { resolvePromptThumbnail } from "@/lib/embeds/result-preview"

export type HomeActivityKind = "prompt" | "career" | "review"

export type HomeActivityItem = {
  kind: HomeActivityKind
  label: string
  title: string
  detail: string | null
  href: string
  at: string
}

export type FeaturedWork =
  | {
      kind: "career"
      href: string
      title: string
      excerpt: string
      badge: string
      meta: string | null
      thumbnailUrl?: string | null
    }
  | {
      kind: "prompt"
      href: string
      title: string
      excerpt: string
      badge: string
      meta: string | null
      thumbnailUrl?: string | null
    }

export type HomeLandingData = {
  /** 대표 작업 두 건이 실린 커리어 글. 글이 비공개면 목록으로 보낸다 */
  works: { uploader: string; platform: string }
  posts: { id: string; title: string; at: string }[]
  postCount: number
  prompt: { href: string; title: string; category: string; example: string; thumbnailUrl: string | null } | null
  promptCount: number
  reviews: { appId: number; title: string; text: string; rating: number }[]
  reviewCount: number
  gameCount: number
  playtimeMinutes: number
}

function excerptOf(value: string, fallback = "", max = 180) {
  const text = plainTextFromContent(value).trim() || fallback.trim()
  if (!text) return ""
  if (text.length <= max) return text
  return `${text.slice(0, max - 1).trim()}…`
}

/** 한 곳이 실패해도 나머지 섹션은 그대로 보이게 각자 기본값으로 떨어뜨린다 */
async function or<T>(promise: Promise<T>, fallback: T): Promise<T> {
  try {
    return await promise
  } catch (error) {
    console.error("[home] 섹션 데이터를 불러오지 못했습니다", error)
    return fallback
  }
}

async function latestPrompt(): Promise<HomeLandingData["prompt"]> {
  const [latest] = await listPublicPrompts(1)
  const prompt = latest ? await getPublicPromptById(latest.id) : null
  if (!prompt) return null
  return {
    href: `/p/${prompt.id}`,
    title: prompt.title,
    category: prompt.category,
    example: excerptOf(prompt.content, "", 260),
    thumbnailUrl: await or(resolvePromptThumbnail(prompt.result_html), null),
  }
}

export async function getHomeLandingData(): Promise<HomeLandingData> {
  const [uploader, platform, posts, postCount, prompt, promptCount, reviews, reviewCount, steam] = await Promise.all([
    or(findPublicCareerHref("X-Free Uploader"), "/work"),
    or(findPublicCareerHref("GLOW 플랫폼"), "/work"),
    or(listPublicCareerPosts(3), []),
    or(countPublicCareerPosts(), 0),
    or(latestPrompt(), null),
    or(countPublicPrompts(), 0),
    or(listLatestPublicGameReviews(6), []),
    or(countPublicGameReviews(), 0),
    or(fetchOwnedGames(), null),
  ])
  const written = reviews.filter((review) => review.review_text?.trim())

  return {
    works: { uploader, platform },
    posts: posts.map((post) => ({ id: post.id, title: post.title, at: post.created_at })),
    postCount,
    prompt,
    promptCount,
    reviews: written.slice(0, 3).map((review) => ({
      appId: review.app_id,
      title: review.game_title,
      text: excerptOf(review.review_text ?? "", "", 90),
      rating: review.rating,
    })),
    reviewCount,
    gameCount: steam?.game_count ?? 0,
    playtimeMinutes: steam?.games.reduce((sum, game) => sum + game.playtime_forever_minutes, 0) ?? 0,
  }
}
