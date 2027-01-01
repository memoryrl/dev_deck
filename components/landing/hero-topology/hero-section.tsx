"use client"

import dynamic from "next/dynamic"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  Component,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from "react"
import { createPortal } from "react-dom"
import { ArrowRight, ArrowUpRight, Check, ChevronRight, Minus, Plus, RotateCcw, X } from "lucide-react"
import { useI18n } from "@/components/i18n/i18n-provider"
import { computeLayout, labelAnchor, OVERSCAN, projectHome } from "@/components/landing/hero-topology/office-layout"
import { useThemeConfig } from "@/components/theme/theme-config-provider"
import { Button } from "@/components/ui/button"
import { lockDocumentScroll } from "@/lib/dom/lock-scroll"
import { supportsWebGL } from "@/lib/dom/webgl"
import {
  escortLinkClick,
  escortTargetLabel,
  isExternalHref,
  registerEscortHandler,
  resolveEscortModule,
  warmRoute,
} from "@/lib/landing/escort-bus"
import { wheelPassesToPageScroll } from "@/components/landing/hero-topology/topology-wheel"
import { DESK_COLOR, type DeskKind, type TopologyData, type TopologyModuleNode } from "@/lib/landing/topology-modules"
import { cn } from "@/lib/utils"

const TopologyScene = dynamic(
  () => import("@/components/landing/hero-topology/topology-scene").then((mod) => mod.TopologyScene),
  { ssr: false }
)

// 연결점(로봇 머리 위)에서 라벨 중심까지 — 머리와 모니터를 가리지 않게 책상마다 옆으로 비킨다(px)
const LABEL_OFFSET: Record<DeskKind, [number, number]> = {
  prompt: [-62, -61],
  career: [-29, -69],
  games: [-13, -50],
  community: [23, -58],
  admin: [0, -48],
}
// 로봇이 문 밖으로 사라진 뒤 화면을 덮는 베일이 다 차오르는 시간 — CSS(.topology-leave-veil)와 맞춘다
const LEAVE_VEIL_MS = 420
const DESKTOP_QUERY = "(min-width: 1024px)"

type Escort = { moduleId: string; href: string; label: string }

/** 3D가 도중에 실패해도 포스터와 메뉴는 그대로 남긴다 */
class SceneBoundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch() {
    this.props.onError()
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

function Dot({ kind, className }: { kind: DeskKind; className?: string }) {
  return <span aria-hidden className={cn("size-2.5 shrink-0 rounded-full", className)} style={{ backgroundColor: DESK_COLOR[kind] }} />
}

/** 고른 책상의 설명과 바로가기 */
function DeskDetail({
  module,
  className,
  onClose,
}: {
  module: TopologyModuleNode
  className?: string
  onClose: () => void
}) {
  const { t } = useI18n()
  const titleId = useId()
  const links = module.items.length > 0 ? module.items : [{ id: module.id, label: t("landing.openModule"), href: module.href, meta: null }]
  return (
    <section
      data-desk-detail=""
      data-escort-handled=""
      aria-labelledby={titleId}
      className={cn("animate-in fade-in slide-in-from-bottom-2 rounded-2xl border bg-card p-5 text-card-foreground duration-200 sm:p-6", className)}
    >
      <div className="flex items-start justify-between gap-3">
        <h2 id={titleId} tabIndex={-1} className="flex items-center gap-2.5 text-xl font-bold outline-none lg:text-2xl">
          <Dot kind={module.kind} />
          {module.label}
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="-mr-2 -mt-2 inline-flex min-h-11 items-center rounded-xl px-3 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          {t("common.close")}
        </button>
      </div>
      <p className="mt-2 break-keep text-[0.9375rem] leading-7 text-muted-foreground">{module.guideDescription}</p>
      <ul className="mt-3 grid grid-cols-2 gap-x-4 lg:mt-5 lg:grid-cols-1 lg:divide-y">
        {links.map((item) => (
          <li key={item.id}>
            <Link
              href={item.href}
              onClick={(event) => escortLinkClick(event, { href: item.href, label: item.label, menuId: module.id })}
              className="group flex min-h-12 items-center gap-3 break-keep font-semibold text-primary hover:underline lg:justify-between lg:text-[1.0625rem]"
            >
              {item.label}
              <ArrowRight className="size-4 shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

/**
 * 홈 첫 화면 — 왼쪽 소개, 오른쪽 3D 사무실. 책상을 고르면 소개 자리가 그 메뉴의 설명으로 바뀐다.
 * 포스터와 라벨이 먼저 뜨고, 같은 크기로 실제 3D 장면이 뒤따른다(모바일은 처음 건드릴 때).
 * 3D를 못 쓰는 환경에서도 포스터 위 메뉴와 상세는 그대로 동작한다.
 */
export function HeroSection({ topology, children }: { topology: TopologyData; children: ReactNode }) {
  const { t } = useI18n()
  const router = useRouter()
  const { config } = useThemeConfig()
  const desks = useMemo(() => topology.modules.filter((module) => !module.vacant), [topology.modules])
  const layout = useMemo(() => computeLayout(topology.modules), [topology.modules])

  const [activeId, setActiveId] = useState<string | null>(null)
  const [focusedId, setFocusedId] = useState<string | null>(null)
  const [expanded, setExpanded] = useState(false)
  const [resetKey, setResetKey] = useState(0)
  const [scene, setScene] = useState<"poster" | "loading" | "ready" | "failed">("poster")
  const [onScreen, setOnScreen] = useState(true)
  const [escort, setEscort] = useState<Escort | null>(null)
  const [leaving, setLeaving] = useState(false)

  const stageRef = useRef<HTMLDivElement>(null)
  const frameRef = useRef<HTMLDivElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const expandButton = useRef<HTMLButtonElement>(null)
  const labels = useRef(new Map<string, HTMLElement>())
  const zoomRef = useRef<((factor: number) => void) | null>(null)
  const navigated = useRef(false)
  const leaveTimer = useRef<number | null>(null)
  const active = desks.find((module) => module.id === activeId) ?? null
  const live = scene === "loading" || scene === "ready"

  const loadScene = useCallback(() => {
    if (!config.heroTopology) return
    setScene((current) => (current === "poster" ? (supportsWebGL() ? "loading" : "failed") : current))
  }, [config.heroTopology])

  // 데스크톱은 첫 화면이 다 그려져 한가해지면 3D로 바꾼다. 모바일은 사무실을 건드릴 때 불러온다
  useEffect(() => {
    if (!window.matchMedia(DESKTOP_QUERY).matches) return
    if (!("requestIdleCallback" in window)) {
      const timer = globalThis.setTimeout(loadScene, 1200)
      return () => globalThis.clearTimeout(timer)
    }
    const idle = window.requestIdleCallback(loadScene, { timeout: 3000 })
    return () => window.cancelIdleCallback(idle)
  }, [loadScene])

  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return
    const observer = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting), { rootMargin: "80px" })
    observer.observe(stage)
    return () => observer.disconnect()
  }, [])

  // 캔버스와 라벨이 있는 프레임에서만 휠 확대를 받는다. 홈 배율의 아래 휠은 페이지 스크롤로 넘긴다
  useEffect(() => {
    const frame = frameRef.current
    if (!frame || scene !== "ready") return
    const onWheel = (event: WheelEvent) => {
      const canvas = frame.querySelector("canvas")
      if (!canvas) return
      if (wheelPassesToPageScroll(event, canvas, { free: expanded, escort: Boolean(escort) })) return
      event.preventDefault()
      if (event.target instanceof Node && canvas.contains(event.target)) return
      canvas.dispatchEvent(
        new WheelEvent("wheel", {
          bubbles: true,
          cancelable: true,
          deltaX: event.deltaX,
          deltaY: event.deltaY,
          deltaMode: event.deltaMode,
          clientX: event.clientX,
          clientY: event.clientY,
          ctrlKey: event.ctrlKey,
          metaKey: event.metaKey,
        })
      )
    }
    frame.addEventListener("wheel", onWheel, { passive: false })
    return () => frame.removeEventListener("wheel", onWheel)
  }, [scene, escort, expanded])

  function buttonOf(id: string) {
    const buttons = rootRef.current?.querySelectorAll<HTMLElement>(`[data-desk="${CSS.escape(id)}"]`) ?? []
    return [...buttons].find((button) => button.offsetParent !== null)
  }

  function select(id: string | null, byKeyboard = false) {
    if (escort) return
    if (id) loadScene()
    const previous = activeId
    setActiveId(id)
    if (id && byKeyboard) {
      // 키보드로 골랐으면 바로 상세를 읽을 수 있게 제목으로 옮긴다
      requestAnimationFrame(() => {
        const details = rootRef.current?.querySelectorAll<HTMLElement>("[data-desk-detail]") ?? []
        const shown = [...details].find((detail) => detail.offsetParent !== null)
        shown?.querySelector<HTMLElement>("h2")?.focus({ preventScroll: expanded })
      })
    }
    if (!id && previous) requestAnimationFrame(() => buttonOf(previous)?.focus({ preventScroll: true }))
  }

  function resetView() {
    if (activeId) select(null)
    setResetKey((key) => key + 1)
  }

  const collapse = useCallback(() => {
    setExpanded(false)
    requestAnimationFrame(() => expandButton.current?.focus({ preventScroll: true }))
  }, [])

  // Esc: 상세 → 크게 보기 순서로 닫는다
  const escapeRef = useRef<() => void>(() => {})
  escapeRef.current = () => {
    if (escort) return
    if (activeId) select(null)
    else if (expanded) collapse()
  }
  const listening = Boolean(activeId) || expanded
  useEffect(() => {
    if (!listening) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) escapeRef.current()
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [listening])

  useEffect(() => {
    if (!expanded) return
    const unlock = lockDocumentScroll()
    stageRef.current?.querySelector<HTMLElement>("button")?.focus({ preventScroll: true })
    return unlock
  }, [expanded])

  // 챗봇 버튼이 상세나 큰 화면을 가리지 않게 접는다(globals.css)
  useEffect(() => {
    const root = document.documentElement
    if (expanded) root.dataset.deskOpen = "full"
    else if (activeId) root.dataset.deskOpen = "inline"
    return () => {
      delete root.dataset.deskOpen
    }
  }, [expanded, activeId])

  // 라벨 대신 아래쪽 버튼을 쓰는 폭에서는 사무실이 보이는 동안에도 챗봇 버튼을 접는다(globals.css)
  useEffect(() => {
    document.documentElement.toggleAttribute("data-office-on", onScreen)
    return () => document.documentElement.removeAttribute("data-office-on")
  }, [onScreen])

  function trapFocus(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (!expanded || event.key !== "Tab" || !stageRef.current) return
    const items = [...stageRef.current.querySelectorAll<HTMLElement>("button, a[href]")].filter((item) => item.offsetParent !== null)
    const edge = event.shiftKey ? items[0] : items.at(-1)
    // 빈 곳을 눌러 초점이 대화상자 자체에 있을 때도 밖으로 새지 않게 한다
    if (document.activeElement !== edge && !(event.shiftKey && document.activeElement === stageRef.current)) return
    event.preventDefault()
    ;(event.shiftKey ? items.at(-1) : items[0])?.focus()
  }

  const navigateTo = useCallback(
    (href: string) => {
      if (navigated.current) return
      navigated.current = true
      if (isExternalHref(href)) window.location.assign(href)
      else router.push(href)
    },
    [router]
  )

  // 로봇이 문 밖으로 사라진 뒤: 베일을 올리고 다 덮이면 이동한다
  const finishEscort = useCallback(() => {
    if (!escort || leaving) return
    setLeaving(true)
    leaveTimer.current = window.setTimeout(() => navigateTo(escort.href), LEAVE_VEIL_MS)
  }, [escort, leaving, navigateTo])

  useEffect(
    () => () => {
      if (leaveTimer.current != null) window.clearTimeout(leaveTimer.current)
    },
    []
  )

  // 상세 링크와 헤더·푸터 메뉴를 누르면 그 책상의 로봇이 문까지 안내한 뒤 이동한다. 3D가 아직
  // 없으면(모바일 첫 화면) 등록하지 않아 공용 오버레이(escort-overlay.tsx)가 대신 맡는다.
  useEffect(() => {
    if (scene !== "ready") return
    return registerEscortHandler((request) => {
      if (escort) return true
      const target = resolveEscortModule(desks, request)
      if (!target) return false
      warmRoute(router, request.href)
      setActiveId(null)
      setFocusedId(null)
      setEscort({
        moduleId: target.id,
        href: request.href,
        label: request.strict ? escortTargetLabel(target, request.href, request.label) : request.label,
      })
      stageRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" })
      return true
    })
  }, [scene, escort, desks, router])

  function deskButtonProps(module: TopologyModuleNode) {
    return {
      type: "button" as const,
      "data-desk": module.id,
      "aria-pressed": activeId === module.id,
      onClick: (event: ReactMouseEvent) => select(activeId === module.id ? null : module.id, event.detail === 0),
      onFocus: () => setFocusedId(module.id),
      onBlur: () => setFocusedId(null),
      onPointerEnter: (event: { pointerType: string }) => {
        if (event.pointerType === "mouse") setFocusedId(module.id)
      },
      onPointerLeave: () => setFocusedId(null),
    }
  }

  const detail = active && !escort ? active : null

  return (
    <div ref={rootRef} className="mx-auto max-w-[86rem] px-5 pb-10 pt-9 lg:px-12 lg:pb-9 lg:pt-12">
      <div className="grid gap-x-8 gap-y-8 lg:grid-cols-[2fr_3fr] lg:items-center xl:grid-cols-[38fr_62fr]">
        <div className="min-w-0">
          <div className={cn(detail && !expanded && "lg:hidden")}>{children}</div>
          {detail && !expanded ? <DeskDetail key={detail.id} module={detail} className="hidden lg:block" onClose={() => select(null)} /> : null}
        </div>

        <div
          ref={stageRef}
          onKeyDown={trapFocus}
          onPointerDown={loadScene}
          {...(expanded ? { role: "dialog", tabIndex: -1, "aria-modal": true, "aria-label": t("landing.officeTitle") } : {})}
          className={cn("min-w-0", expanded ? "fixed inset-0 z-[70] flex flex-col bg-background outline-none" : "relative")}
        >
          {expanded ? (
            <div className="relative z-10 flex items-center justify-between gap-3 px-5 py-3 lg:px-8">
              <p className="text-lg font-bold">{t("landing.officeTitle")}</p>
              <div className="flex gap-2">
                <Button type="button" variant="outline" className="h-11 rounded-xl px-4" onClick={resetView}>
                  <RotateCcw aria-hidden />
                  {t("landing.officeReset")}
                </Button>
                <Button type="button" variant="outline" className="h-11 rounded-xl px-4" onClick={collapse}>
                  <X aria-hidden />
                  {t("common.close")}
                </Button>
              </div>
            </div>
          ) : null}

          <div ref={frameRef} className={cn("relative isolate", expanded ? "min-h-0 flex-1 overflow-hidden" : "-mx-5 aspect-[3/2] lg:mx-0")}>
            {/* 돌릴 때 모서리가 잘리지 않게 캔버스를 프레임 위아래로 조금 더 넓힌다 */}
            <div
              className="absolute inset-x-0"
              style={expanded ? { top: 0, bottom: 0 } : { top: `${OVERSCAN * -50}%`, bottom: `${OVERSCAN * -50}%` }}
            >
              {scene === "ready" ? null : (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/hero/office-day.webp" alt={t("landing.officeAlt")} width={1548} height={1197} loading="lazy" decoding="async" className="size-full object-contain dark:hidden" />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/hero/office-night.webp" alt={t("landing.officeAlt")} width={1548} height={1197} loading="lazy" decoding="async" className="hidden size-full object-contain dark:block" />
                </>
              )}
              {live ? (
                <div className={cn("absolute inset-0 transition-opacity duration-300", scene === "ready" ? "opacity-100" : "opacity-0")}>
                  <SceneBoundary onError={() => setScene("failed")}>
                    <TopologyScene
                      data={topology}
                      activeModuleId={activeId}
                      onSelectModule={select}
                      focusedModuleId={focusedId}
                      onFocusModule={setFocusedId}
                      active={onScreen || expanded}
                      free={expanded}
                      resetKey={resetKey}
                      zoomRef={zoomRef}
                      greeting={active ? { title: t("landing.robotHello", { label: active.label }), detail: t("landing.robotHelloDetail") } : undefined}
                      labels={labels}
                      onReady={() => setScene("ready")}
                      escortModuleId={escort?.moduleId ?? null}
                      escortSpeech={
                        escort
                          ? { title: t("landing.robotFollowMe"), detail: t("landing.robotFollowMeDetail", { label: escort.label }) }
                          : undefined
                      }
                      onEscortExit={finishEscort}
                    />
                  </SceneBoundary>
                </div>
              ) : null}

              {/* 책상 라벨 — 넓은 화면에서만. 좁은 화면은 아래 버튼을 쓴다 */}
              <div className={cn("pointer-events-none absolute inset-0 hidden", !escort && (!expanded || scene === "ready") && "xl:block")}>
                {desks.map((module) => {
                  const seat = layout.seats.get(module.id)
                  if (!seat) return null
                  const at = projectHome(layout, labelAnchor(seat))
                  const [dx, dy] = LABEL_OFFSET[module.kind]
                  const lit = activeId === module.id || focusedId === module.id
                  return (
                    <div
                      key={module.id}
                      ref={(element) => {
                        if (element) labels.current.set(module.id, element)
                        else labels.current.delete(module.id)
                      }}
                      // 고른 로봇은 같은 자리에 말풍선이 뜬다
                      className={cn("absolute size-0", activeId === module.id && scene === "ready" && "invisible")}
                      style={{ left: `${at.left}%`, top: `${at.top}%` }}
                    >
                      <svg aria-hidden className="absolute overflow-visible text-muted-foreground" width="1" height="1">
                        <line x1={0} y1={0} x2={dx} y2={dy} stroke="currentColor" strokeWidth={1.25} strokeOpacity={0.7} />
                      </svg>
                      <span
                        aria-hidden
                        className="absolute -left-[5px] -top-[5px] size-2.5 rounded-full ring-[1.5px] ring-white"
                        style={{ backgroundColor: DESK_COLOR[module.kind] }}
                      />
                      <button
                        {...deskButtonProps(module)}
                        className="group pointer-events-auto absolute inline-flex min-h-11 -translate-x-1/2 -translate-y-1/2 items-center rounded-full focus-visible:outline-none"
                        style={{ left: dx, top: dy }}
                      >
                        <span
                          className={cn(
                            "inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-full border bg-card px-4 text-sm font-semibold text-card-foreground shadow-[0_4px_14px_-6px_rgb(14_28_54/0.35)] transition-colors duration-150 group-focus-visible:ring-2 group-focus-visible:ring-ring",
                            lit ? "border-primary" : "border-transparent dark:border-border"
                          )}
                        >
                          <Dot kind={module.kind} className="size-2" />
                          {module.label}
                        </span>
                      </button>
                    </div>
                  )
                })}
              </div>
            </div>

            {scene === "ready" && !escort ? (
              <div
                className={cn(
                  "absolute bottom-2 right-5 z-50 flex overflow-hidden rounded-xl border bg-card text-card-foreground lg:bottom-auto",
                  expanded ? "lg:right-8 lg:top-2" : "lg:right-0 lg:top-0"
                )}
              >
                {[
                  { label: t("landing.zoomOut"), icon: Minus, onClick: () => zoomRef.current?.(1 / 1.35) },
                  { label: t("landing.zoomIn"), icon: Plus, onClick: () => zoomRef.current?.(1.35) },
                  // 크게 보기에는 위쪽 막대에 이미 있다
                  ...(expanded ? [] : [{ label: t("landing.officeReset"), icon: RotateCcw, onClick: resetView }]),
                ].map(({ label, icon: Icon, onClick }) => (
                  <button
                    key={label}
                    type="button"
                    aria-label={label}
                    title={label}
                    onClick={onClick}
                    className="inline-flex size-11 items-center justify-center text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:-outline-offset-2"
                  >
                    <Icon className="size-4" aria-hidden />
                  </button>
                ))}
              </div>
            ) : null}

            {/* 안내 연출을 기다리기 싫으면 바로 이동 */}
            {escort && !leaving ? (
              <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex justify-center">
                <button
                  type="button"
                  onClick={() => {
                    // 기다리지 않고 바로 옮기되, 새 화면이 올 때까지 눌렸다는 표시로 베일을 함께 올린다
                    setLeaving(true)
                    navigateTo(escort.href)
                  }}
                  className="topology-escort-skip pointer-events-auto inline-flex min-h-11 items-center gap-1.5 rounded-full border bg-card px-4 text-sm font-semibold text-card-foreground"
                >
                  {t("landing.escortSkip")}
                  <ArrowRight className="size-3.5" aria-hidden />
                </button>
              </div>
            ) : null}
          </div>

          <div className={cn("relative z-10", expanded ? "mx-auto w-full max-w-5xl px-5 pb-5 lg:pb-8" : "mt-3 xl:mt-0")}>
            {expanded ? null : (
              <div className="flex min-h-11 items-center justify-between gap-4 xl:grid xl:grid-cols-[1fr_auto_1fr]">
                <p className="font-semibold xl:col-start-2 xl:text-sm xl:font-normal xl:text-muted-foreground">
                  <span className="xl:hidden">{t("landing.deskPick")}</span>
                  <span className="hidden xl:inline">{t("landing.deskHint")}</span>
                </p>
                <button
                  ref={expandButton}
                  type="button"
                  onClick={() => {
                    loadScene()
                    setExpanded(true)
                  }}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl text-sm font-medium text-muted-foreground hover:text-foreground xl:justify-self-end xl:px-3 xl:text-foreground"
                >
                  {t("landing.officeExpand")}
                  <ArrowUpRight className="size-4" aria-hidden />
                </button>
              </div>
            )}
            <div className={cn("grid grid-cols-2 gap-2.5 sm:gap-3", expanded ? "sm:grid-cols-4 xl:hidden" : "sm:grid-cols-4 lg:grid-cols-2 xl:hidden")}>
              {desks.map((module) => {
                const selected = activeId === module.id
                return (
                  <button
                    key={module.id}
                    {...deskButtonProps(module)}
                    className={cn(
                      "flex min-h-12 min-w-0 items-center gap-2 rounded-xl border bg-card px-3 min-[375px]:gap-2.5 min-[375px]:px-4 text-left text-[0.9375rem] font-semibold text-card-foreground transition-colors duration-150",
                      selected && "border-current"
                    )}
                    style={
                      selected
                        ? {
                            borderColor: DESK_COLOR[module.kind],
                            backgroundColor: `color-mix(in srgb, ${DESK_COLOR[module.kind]} 16%, hsl(var(--card)))`,
                          }
                        : undefined
                    }
                  >
                    <Dot kind={module.kind} />
                    <span className="min-w-0 flex-1 break-words leading-tight">{module.label}</span>
                    {selected ? <Check className="size-4 shrink-0" aria-hidden /> : <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />}
                  </button>
                )
              })}
            </div>
            {detail ? <DeskDetail key={detail.id} module={detail} className={cn("mt-4", !expanded && "lg:hidden")} onClose={() => select(null)} /> : null}
          </div>
        </div>
      </div>

      {/* 로봇이 나간 뒤 화면 전체를 덮고 실제 페이지 이동으로 이어지는 베일 */}
      {escort && leaving
        ? createPortal(
            <div className="topology-leave-veil" role="status" aria-live="polite">
              <p className="topology-leave-veil-text">{t("landing.escortLeaving", { label: escort.label })}</p>
            </div>,
            document.body
          )
        : null}
    </div>
  )
}
