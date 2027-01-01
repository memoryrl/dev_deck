"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useCallback, useEffect, useId, useRef, useState, type MouseEvent as ReactMouseEvent } from "react"
import { ArrowUpRight, Menu, X } from "lucide-react"
import { EscortOverlay } from "@/components/landing/hero-topology/escort-overlay"
import { AccountMenu, GuestMenu } from "@/components/layout/account-menu"
import { BrandMark } from "@/components/layout/brand-mark"
import { PublicMobileNav } from "@/components/layout/public-mobile-nav"
import { NotificationCenter } from "@/components/notifications/notification-center"
import { megaIdFromLabelKey, publicMenus, type MegaId } from "@/components/layout/public-nav-data"
import { ThemeToggle } from "@/components/layout/theme-toggle"
import { useI18n } from "@/components/i18n/i18n-provider"
import { escortLinkClick } from "@/lib/landing/escort-bus"
import { isActiveHref, pickActiveHref } from "@/lib/menus/active"
import { localizeNavNodes } from "@/lib/menus/label"
import { cn } from "@/lib/utils"
import type { SessionUserView } from "@/lib/auth/session-user"
import type { NavNode } from "@/types/menu"
import type { AdminSidebarGroup } from "@/components/layout/admin-nav"

const navItem =
  "inline-flex min-h-11 items-center rounded-xl px-3.5 text-base font-medium text-foreground transition-colors hover:bg-foreground/[0.06]"
const iconButton = "size-11 rounded-xl [&_svg]:size-5"

const HIGHLIGHT_BG: Record<MegaId | "default", string> = {
  prompt: "bg-[#1f63bf]",
  career: "bg-[#138254]",
  games: "bg-[#c23f2c]",
  community: "bg-[#7443bd]",
  default: "bg-[#1649d8]",
}

function MegaHighlight({
  href,
  scene,
  title,
  body,
  cta,
  onNavigate,
}: {
  href: string
  scene: keyof typeof HIGHLIGHT_BG
  title: string
  body: string
  cta: string
  onNavigate: (event: ReactMouseEvent<HTMLAnchorElement>) => void
}) {
  return (
    <Link
      href={href}
      className={cn("group flex min-h-[14rem] flex-col justify-between p-7 text-white", HIGHLIGHT_BG[scene])}
      onClick={onNavigate}
    >
      <span>
        <span className="block font-display text-2xl font-bold tracking-tight">{title}</span>
        <span className="mt-2 block max-w-sm break-keep text-[0.9375rem] leading-relaxed text-white/90">{body}</span>
      </span>
      <span className="mt-8 inline-flex items-center gap-1.5 text-[0.9375rem] font-semibold">
        {cta}
        <ArrowUpRight className="size-4" aria-hidden />
      </span>
    </Link>
  )
}

function fallbackNodes(
  edit: Record<string, string>,
  t: (key: string) => string,
  owner: boolean
): NavNode[] {
  return publicMenus.map((menu) => ({
    id: menu.id,
    label: t(menu.labelKey),
    labelKey: menu.labelKey,
    href: null,
    children: menu.groups.flatMap((group) =>
      group.links
        .filter((link) => owner || link.noteKey !== "mega.adminOnly")
        .map((link) => ({
          id: link.href + link.labelKey,
          label: t(link.labelKey),
          labelKey: link.labelKey,
          href: edit[link.href as keyof typeof edit] ?? link.href,
          note: link.noteKey ? t(link.noteKey) : undefined,
        }))
    ),
  }))
}

export function PublicHeaderNav({
  account,
  navNodes = [],
  adminMenus = [],
}: {
  account: SessionUserView | null
  navNodes?: NavNode[]
  adminMenus?: AdminSidebarGroup[]
}) {
  const [open, setOpen] = useState<string | null>(null)
  const [drawer, setDrawer] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const labelId = useId()
  const { t, locale } = useI18n()
  const owner = Boolean(account?.isOwner)
  const edit = {
    __prompt__: owner ? "/promptkit" : "/login",
    __career__: owner ? "/career" : "/login",
    __steam__: owner ? "/steam" : "/login",
    __boards__: owner ? "/site/boards" : "/login",
  }
  const nodes = localizeNavNodes(
    navNodes.length > 0 ? navNodes : fallbackNodes(edit, t, owner),
    t,
    locale
  )
  const pathname = usePathname()
  // 헤더의 모든 링크 중 현재 화면과 가장 구체적으로 맞는 하나를 활성으로 삼는다.
  const activeHref = pickActiveHref(
    pathname,
    nodes.flatMap((menu) => [menu.href, ...menu.children.map((child) => child.href)])
  )
  const activeNode = nodes.find((menu) => menu.id === open)
  // DB 메뉴 id는 UUID라 MegaId(prompt/career/games)와 다르다.
  // label_key(또는 한글 라벨에서 추론한 키)로 static mega 카피(부연설명·색)를 맞춘다.
  const staticMega =
    publicMenus.find((menu) => menu.id === open) ??
    (activeNode
      ? publicMenus.find((menu) => menu.labelKey === activeNode.labelKey) ??
        publicMenus.find((menu) => menu.id === megaIdFromLabelKey(activeNode.labelKey)) ??
        publicMenus.find((menu) => t(menu.labelKey) === activeNode.label)
      : undefined)
  const highlightHref = staticMega ? staticMega.highlight.href : activeNode?.children[0]?.href ?? "/"
  const closeDrawer = useCallback(() => setDrawer(false), [])

  // 메뉴 링크 클릭: 메가 메뉴를 닫고, 랜딩 토폴로지가 보이는 중이면 로봇 안내 연출을 거쳐 이동한다
  function navigate(event: ReactMouseEvent<HTMLAnchorElement>, href: string, label: string, menuId?: string | null) {
    setOpen(null)
    escortLinkClick(event, { href, label, menuId })
  }

  useEffect(() => {
    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(null)
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(null)
    }
    function onResize() {
      if (window.innerWidth >= 1024) setDrawer(false)
      else setOpen(null)
    }
    document.addEventListener("pointerdown", onPointerDown)
    document.addEventListener("keydown", onKey)
    window.addEventListener("resize", onResize)
    return () => {
      document.removeEventListener("pointerdown", onPointerDown)
      document.removeEventListener("keydown", onKey)
      window.removeEventListener("resize", onResize)
    }
  }, [])

  return (
    <div ref={rootRef} className="relative" data-escort-handled="">
      <div
        className={cn(
          "relative border-b bg-card",
          activeNode && "absolute inset-x-0 top-0 z-40 shadow-[0_24px_48px_-28px_rgb(14_28_54/0.45)]",
          drawer && "z-[60]"
        )}
      >
        <div className="theme-w-header relative z-10 mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-5 lg:h-[4.75rem] lg:px-12">
          <Link href="/" onClick={() => setOpen(null)}>
            <BrandMark className="[&_svg]:hidden lg:[&_svg]:block" />
          </Link>
          <nav className="hidden items-center justify-end gap-1 lg:flex xl:gap-5">
            {nodes.map((menu) => {
              const expanded = open === menu.id
              const current =
                isActiveHref(activeHref, menu.href) || menu.children.some((child) => isActiveHref(activeHref, child.href))
              const rootHref = menu.href
              if (rootHref && menu.children.length === 0) {
                return (
                  <Link
                    key={menu.id}
                    href={rootHref}
                    className={cn(
                      navItem,
                      current && "font-bold"
                    )}
                    aria-current={current ? "page" : undefined}
                    onClick={(event) => navigate(event, rootHref, menu.label, menu.id)}
                  >
                    {menu.label}
                  </Link>
                )
              }
              return (
                <button
                  key={menu.id}
                  type="button"
                  className={cn(
                    navItem,
                    expanded && "bg-foreground/[0.07]",
                    current && "font-bold"
                  )}
                  aria-expanded={expanded}
                  aria-controls={`${labelId}-panel`}
                  onClick={() => setOpen(expanded ? null : menu.id)}
                >
                  {menu.label}
                </button>
              )
            })}
            <span aria-hidden className="mx-3 h-5 w-px bg-border" />
            <ThemeToggle className={iconButton} />
            {account ? <NotificationCenter userKey={account.email} /> : null}
            {account ? (
              <AccountMenu user={account} showAdminNav adminMenus={adminMenus} onOpen={() => setOpen(null)} />
            ) : (
              <GuestMenu className={navItem} onOpen={() => setOpen(null)} />
            )}
          </nav>
          <div className="flex items-center gap-1 lg:hidden">
            {account ? <NotificationCenter userKey={account.email} /> : null}
            <ThemeToggle className={iconButton} />
            <button
              type="button"
              className="relative z-[70] -mr-2.5 inline-flex size-11 shrink-0 items-center justify-center rounded-xl hover:bg-foreground/[0.06]"
              aria-expanded={drawer}
              aria-controls="public-mobile-nav"
              aria-label={drawer ? t("common.closeMenu") : t("common.openMenu")}
              onClick={() => {
                setOpen(null)
                setDrawer((value) => !value)
              }}
            >
              {drawer ? <X className="size-5" /> : <Menu className="size-5" />}
            </button>
          </div>
        </div>

        {activeNode ? (
          <div
            id={`${labelId}-panel`}
            // open(null → id)로 처음 열릴 때만 마운트되므로 이 진입 애니메이션은 열 때만
            // 재생된다 — 열린 채로 다른 메뉴로 옮겨갈 때는 activeNode만 바뀌고 이 div는
            // 그대로라 다시 슬라이드되지 않는다. 닫을 때는 그냥 언마운트(기존처럼 즉시 사라짐).
            className="relative z-10 hidden lg:block lg:animate-in lg:slide-in-from-top-4 lg:fade-in lg:duration-300 lg:ease-out"
            role="region"
            aria-label={activeNode.label}
          >
            <div className="theme-w-header mx-auto max-w-6xl px-5 pb-8 pt-2 lg:px-12">
              <div className="grid overflow-hidden rounded-2xl border bg-background md:grid-cols-[minmax(0,1.15fr)_minmax(0,1.65fr)]">
                <MegaHighlight
                  href={highlightHref}
                  scene={staticMega?.id ?? "default"}
                  title={staticMega ? staticMega.highlight.title : activeNode.label}
                  body={staticMega ? t(staticMega.highlight.bodyKey) : t("mega.fallbackBody")}
                  cta={staticMega ? t(staticMega.highlight.ctaKey) : activeNode.children[0]?.label ?? t("common.shortcut")}
                  onNavigate={(event) => navigate(event, highlightHref, activeNode.label, activeNode.id)}
                />
                <div className="grid gap-1 p-3 sm:grid-cols-2 sm:p-4">
                  {staticMega
                    ? staticMega.groups
                        .map((group) => ({
                          ...group,
                          links: group.links.filter((link) => owner || link.noteKey !== "mega.adminOnly"),
                        }))
                        .filter((group) => group.links.length > 0)
                        .map((group) => (
                        <div key={group.titleKey} className="px-2 py-2">
                          <p className="px-3 text-xs font-semibold text-muted-foreground">
                            {t(group.titleKey)}
                          </p>
                          <ul className="mt-2 space-y-0.5">
                            {group.links.map((link) => {
                              const linkHref = edit[link.href as keyof typeof edit] ?? link.href
                              const linkCurrent = isActiveHref(activeHref, linkHref)
                              return (
                              <li key={link.href + link.labelKey}>
                                <Link
                                  href={linkHref}
                                  className="block rounded-xl px-3 py-2.5 transition-colors hover:bg-foreground/[0.05]"
                                  aria-current={linkCurrent ? "page" : undefined}
                                  onClick={(event) => navigate(event, linkHref, t(link.labelKey), activeNode.id)}
                                >
                                  <span className={cn("text-sm font-medium", linkCurrent && "font-bold")}>{t(link.labelKey)}</span>
                                  {link.noteKey ? (
                                    <span className="mt-0.5 block text-xs text-muted-foreground">{t(link.noteKey)}</span>
                                  ) : null}
                                </Link>
                              </li>
                              )
                            })}
                          </ul>
                        </div>
                      ))
                    : (
                        <div className="px-2 py-2 sm:col-span-2">
                          <p className="px-3 text-xs font-semibold text-muted-foreground">
                            {t("common.shortcut")}
                          </p>
                          <ul className="mt-2 space-y-0.5">
                            {activeNode.children.map((link) => {
                              const linkCurrent = isActiveHref(activeHref, link.href)
                              return (
                                <li key={link.id}>
                                  <Link
                                    href={link.href}
                                    className="block rounded-xl px-3 py-2.5 transition-colors hover:bg-foreground/[0.05]"
                                    aria-current={linkCurrent ? "page" : undefined}
                                    onClick={(event) => navigate(event, link.href, link.label, activeNode.id)}
                                  >
                                    <span className={cn("text-sm font-medium", linkCurrent && "font-bold")}>{link.label}</span>
                                  </Link>
                                </li>
                              )
                            })}
                          </ul>
                        </div>
                      )}
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </div>
      {activeNode ? (
        <div className="h-14 lg:h-[4.75rem]" aria-hidden />
      ) : null}
      <PublicMobileNav
        open={drawer}
        onClose={closeDrawer}
        account={account}
        navNodes={nodes}
        adminMenus={adminMenus}
      />
      {/* 랜딩 토폴로지 슬라이드가 화면에 없어도 메뉴 클릭 시 로봇 안내 연출을 띄우는 예비 안내자.
          body로 포털되므로 헤더 안에 있어도 헤더 위 전체 화면을 덮는다. */}
      <EscortOverlay navNodes={nodes} owner={owner} />
    </div>
  )
}
