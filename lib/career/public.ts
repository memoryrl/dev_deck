import { cache } from "react"
import { canViewSystemBoard, currentAccessRole } from "@/lib/boards/access"
import { MEMORY_TTL, memoryKey, withMemoryCache } from "@/lib/cache/memory"
import {
  emptyPage,
  fetchPagedRows,
  ilikeContains,
  LIST_PAGE_SIZE,
  type PagedResult,
} from "@/lib/pagination"
import { createClient } from "@/lib/supabase/server"
import { isSupabaseConfigured } from "@/lib/utils"
import type { CareerPost, CareerSkill } from "@/types/career"

export const PUBLIC_CAREER_TEASER_LIMIT = 6
export const PUBLIC_SKILL_LIMIT = 8

const CAREER_LIST_SELECT =
  "id, title, excerpt, post_type, company, role, period_start, period_end, skills, tags, is_public, created_at, updated_at"
const SKILL_LIST_SELECT = "id, name, category, proficiency, years, summary, is_public, sort_order, created_at, updated_at"

function asCareerListItem(row: Omit<CareerPost, "content" | "user_id">): CareerPost {
  return { ...row, user_id: "", content: "" }
}

function asSkillListItem(row: Omit<CareerSkill, "user_id">): CareerSkill {
  return { ...row, user_id: "" }
}

export const listPublicCareerPosts = cache(async (limit?: number): Promise<CareerPost[]> => {
  if (!isSupabaseConfigured()) return []
  if (!(await canViewSystemBoard("career"))) return []
  const role = await currentAccessRole()
  const key = limit ? `${memoryKey.career(role)}:${limit}` : memoryKey.career(role)
  return withMemoryCache(key, MEMORY_TTL.publicList, async () => {
    const supabase = await createClient()
    let query = supabase
      .from("career_posts")
      .select(CAREER_LIST_SELECT)
      .eq("is_public", true)
      .order("created_at", { ascending: false })
    if (limit) query = query.limit(limit)
    const { data } = await query
    return ((data as Omit<CareerPost, "content" | "user_id">[]) ?? []).map(asCareerListItem)
  })
})

export async function listRecentPublicCareerPosts(limit = PUBLIC_CAREER_TEASER_LIMIT): Promise<CareerPost[]> {
  return listPublicCareerPosts(limit)
}

export async function listCareerPostsPage({
  page,
  q = "",
  publicOnly = false,
  sort = "created_at",
}: {
  page: number
  q?: string
  publicOnly?: boolean
  /** "period"는 등록일이 아니라 근무·활동 기간(시작일 기준, 동률이면 종료일) 내림차순 —
   *  회사 연혁처럼 최신이 위, 과거가 아래로 가는 /work 타임라인 전용 정렬. */
  sort?: "created_at" | "period"
}): Promise<PagedResult<CareerPost>> {
  if (!isSupabaseConfigured()) return emptyPage(page)
  if (publicOnly && !(await canViewSystemBoard("career"))) return emptyPage(page)
  const supabase = await createClient()
  const needle = q.trim()
  return fetchPagedRows(page, LIST_PAGE_SIZE, async (from, to) => {
    let query = supabase
      .from("career_posts")
      .select(CAREER_LIST_SELECT, { count: "exact" })
    query =
      sort === "period"
        ? query
            .order("period_start", { ascending: false, nullsFirst: false })
            .order("period_end", { ascending: false, nullsFirst: false })
            .order("created_at", { ascending: false })
        : query.order("created_at", { ascending: false })
    if (publicOnly) query = query.eq("is_public", true)
    if (needle) query = query.ilike("title", ilikeContains(needle))
    const { data, error, count } = await query.range(from, to)
    if (error) return null
    return {
      rows: ((data as Omit<CareerPost, "content" | "user_id">[]) ?? []).map(asCareerListItem),
      total: count ?? 0,
    }
  })
}

export const countPublicCareerPosts = cache(async (): Promise<number> => {
  if (!isSupabaseConfigured()) return 0
  if (!(await canViewSystemBoard("career"))) return 0
  const role = await currentAccessRole()
  return withMemoryCache(`${memoryKey.career(role)}:count`, MEMORY_TTL.publicList, async () => {
    const supabase = await createClient()
    const { count } = await supabase
      .from("career_posts")
      .select("id", { count: "exact", head: true })
      .eq("is_public", true)
    return count ?? 0
  })
})

export const getFeaturedPublicCareer = cache(async (): Promise<CareerPost | null> => {
  if (!isSupabaseConfigured()) return null
  if (!(await canViewSystemBoard("career"))) return null
  const role = await currentAccessRole()
  return withMemoryCache(`${memoryKey.career(role)}:featured`, MEMORY_TTL.publicList, async () => {
    const supabase = await createClient()
    const { data: project } = await supabase
      .from("career_posts")
      .select(CAREER_LIST_SELECT)
      .eq("is_public", true)
      .eq("post_type", "project")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle()
    if (project) return asCareerListItem(project as Omit<CareerPost, "content" | "user_id">)
    const { data: latest } = await supabase
      .from("career_posts")
      .select(CAREER_LIST_SELECT)
      .eq("is_public", true)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle()
    return latest ? asCareerListItem(latest as Omit<CareerPost, "content" | "user_id">) : null
  })
})

/** 본문에 이 이름이 나오는 가장 최근 공개 글의 주소. 없으면 커리어 목록 */
export async function findPublicCareerHref(name: string): Promise<string> {
  if (!isSupabaseConfigured()) return "/work"
  if (!(await canViewSystemBoard("career"))) return "/work"
  const role = await currentAccessRole()
  return withMemoryCache(`${memoryKey.career(role)}:mention:${name}`, MEMORY_TTL.publicList, async () => {
    const supabase = await createClient()
    const { data } = await supabase
      .from("career_posts")
      .select("id")
      .eq("is_public", true)
      .ilike("content", ilikeContains(name))
      .order("period_start", { ascending: false, nullsFirst: false })
      .limit(1)
      .maybeSingle()
    return data ? `/work/${data.id}` : "/work"
  })
}

export async function getPublicCareerPostById(id: string): Promise<CareerPost | null> {
  if (!isSupabaseConfigured()) return null
  if (!(await canViewSystemBoard("career"))) return null
  const supabase = await createClient()
  const { data } = await supabase
    .from("career_posts")
    .select("*")
    .eq("id", id)
    .eq("is_public", true)
    .maybeSingle()
  return (data as CareerPost | null) ?? null
}

export const listPublicCareerSkills = cache(async (limit?: number): Promise<CareerSkill[]> => {
  if (!isSupabaseConfigured()) return []
  if (!(await canViewSystemBoard("career"))) return []
  const role = await currentAccessRole()
  const key = limit ? `${memoryKey.skills(role)}:${limit}` : memoryKey.skills(role)
  return withMemoryCache(key, MEMORY_TTL.publicList, async () => {
    const supabase = await createClient()
    let query = supabase
      .from("career_skills")
      .select(SKILL_LIST_SELECT)
      .eq("is_public", true)
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true })
    if (limit) query = query.limit(limit)
    const { data } = await query
    return ((data as Omit<CareerSkill, "user_id">[]) ?? []).map(asSkillListItem)
  })
})
