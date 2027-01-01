import { ADMIN_NAV } from "@/components/layout/admin-nav"
import { megaIdFromLabelKey, publicMenus, type MegaId } from "@/components/layout/public-nav-data"
import { resolveMenuLabelKey } from "@/lib/menus/label"
import type { NavNode } from "@/types/menu"

// 토폴로지(3D 오피스) 데이터 타입과, 서버·클라이언트 어디서나 쓸 수 있는 순수 빌더.
// Supabase를 만지는 서버 쪽 조립은 lib/landing/topology.ts에 있다. 헤더가 이미 가진
// 내비 트리(NavNode)로 같은 모양의 데이터를 클라이언트에서 만들 수 있어야 하는 이유는,
// 랜딩 밖 화면에서 메뉴를 눌렀을 때도 오버레이로 로봇 안내 연출을 띄우기 위해서다.

/** 책상의 쓰임 — 로봇 색, 모니터 화면, 대표 소품을 정한다 */
export type DeskKind = MegaId | "admin"

/** 메뉴 포인트 색. 라이트·다크 공통으로 작은 점과 소품에만 쓴다 */
export const DESK_COLOR: Record<DeskKind, string> = {
  prompt: "#2673dd",
  career: "#138254",
  games: "#e95540",
  community: "#8651d5",
  admin: "#c47a1c",
}

export type TopologyItemNode = {
  id: string
  label: string
  meta: string | null
  href: string
}

export type TopologyModuleNode = {
  id: string
  label: string
  href: string
  kind: DeskKind
  isLead: boolean
  restricted: boolean
  /** 관리자 자리: 비로그인·일반회원에게는 로봇 없이 배경 책상으로만 둔다 */
  vacant: boolean
  /** 로봇 말풍선 부연설명 (헤더 메가 메뉴와 동일한 카피) */
  guideDescription: string
  items: TopologyItemNode[]
}

export type TopologyData = {
  modules: TopologyModuleNode[]
}

export const MAX_ITEMS_PER_MODULE = 4
export const ADMIN_MODULE_ID = "admin-dashboard"

type Translate = (key: string) => string

const KIND_ORDER: MegaId[] = ["prompt", "career", "games", "community"]

/** 메뉴가 어떤 책상인지 정한다. 아는 메뉴가 아니면(관리자가 새로 추가) 순서대로 돌려 쓴다 */
export function resolveDeskKind(item: { label: string; label_key?: string | null }, index: number): MegaId {
  return megaIdFromLabelKey(resolveMenuLabelKey({ label: item.label, labelKey: item.label_key })) ?? KIND_ORDER[index % KIND_ORDER.length]
}

/** 좌석 순서는 헤더 메뉴 정렬과 별개로 고정한다 — 메뉴 순서를 바꿔도 로봇 자리는 그대로다 */
export function sortBySeat(modules: TopologyModuleNode[]) {
  return [...modules].sort((a, b) => KIND_ORDER.indexOf(a.kind as MegaId) - KIND_ORDER.indexOf(b.kind as MegaId))
}

export function resolveModuleGuideDescription(
  item: { label: string; label_key?: string | null },
  t: Translate,
  isAdminModule: boolean
): string {
  if (isAdminModule) return t("landing.moduleAdminGuide")
  const key = resolveMenuLabelKey({ label: item.label, labelKey: item.label_key })
  const megaId = megaIdFromLabelKey(key)
  const mega =
    publicMenus.find((menu) => menu.labelKey === key) ??
    publicMenus.find((menu) => menu.id === megaId) ??
    publicMenus.find((menu) => t(menu.labelKey) === item.label)
  if (mega) return t(mega.highlight.bodyKey)
  return t("mega.fallbackBody")
}

// 관리자 대시보드 좌석. 관리자가 아니면 로봇 없이 배경 가구로만 남는다
// — 다섯 번째 메뉴처럼 보이지 않도록 라벨도 붙이지 않는다.
export function buildAdminModule(t: Translate, vacant: boolean): TopologyModuleNode {
  return {
    id: ADMIN_MODULE_ID,
    label: t("dashboard.adminMenu"),
    href: vacant ? "/" : (ADMIN_NAV[0]?.href ?? "/site/dashboard"),
    kind: "admin",
    isLead: true,
    restricted: vacant,
    vacant,
    guideDescription: resolveModuleGuideDescription(
      { label: t("dashboard.adminMenu"), label_key: "dashboard.adminMenu" },
      t,
      true
    ),
    items: vacant
      ? []
      : ADMIN_NAV.slice(0, MAX_ITEMS_PER_MODULE).map((entry) => ({
          id: entry.href,
          label: t(entry.labelKey),
          meta: null,
          href: entry.href,
        })),
  }
}

/**
 * 헤더 내비 트리(라벨은 이미 현지화된 상태)로 토폴로지 데이터를 만든다 — 랜딩의
 * buildLandingTopology()와 같은 모양이라 같은 씬 컴포넌트에 그대로 넘길 수 있다.
 */
export function topologyFromNavNodes(nodes: NavNode[], owner: boolean, t: Translate): TopologyData {
  const members: TopologyModuleNode[] = nodes.map((node, index) => {
    const items: TopologyItemNode[] = node.children.slice(0, MAX_ITEMS_PER_MODULE).map((child) => ({
      id: child.id,
      label: child.label,
      meta: null,
      href: child.href,
    }))
    return {
      id: node.id,
      label: node.label,
      href: node.href?.trim() || items[0]?.href || "/",
      kind: resolveDeskKind({ label: node.label, label_key: node.labelKey }, index),
      isLead: false,
      restricted: false,
      vacant: false,
      guideDescription: resolveModuleGuideDescription({ label: node.label, label_key: node.labelKey }, t, false),
      items,
    }
  })
  return { modules: [buildAdminModule(t, !owner), ...sortBySeat(members)] }
}
