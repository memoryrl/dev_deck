"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { ArrowRight, X } from "lucide-react"
import {
  NOTICE_DISMISSED_COOKIE,
  NOTICE_POPUP_PATH,
  NOTICE_POPUP_WINDOW_NAME,
  markNoticePopupOpened,
  noticePopupClosedThisVisit,
  noticePopupFeatures,
  persistNoticePopupDismissed,
  readNoticePopupDismissedId,
  type NoticePopupMode,
} from "@/lib/boards/notice-popup-window"
import { useI18n } from "@/components/i18n/i18n-provider"

/** 공지 — 기본은 헤더 아래 한 줄 링크. 관리자가 "새 창"을 고른 경우에만 별도 창으로 띄운다 */
export function NoticeBar({ id, title, href, mode }: { id: string; title: string; href: string; mode: NoticePopupMode }) {
  const pathname = usePathname()
  const { t } = useI18n()
  const [hidden, setHidden] = useState(false)
  const away = pathname.startsWith("/login") || pathname.startsWith("/auth") || pathname.startsWith(NOTICE_POPUP_PATH)

  useEffect(() => {
    if (readNoticePopupDismissedId() === id) setHidden(true)
  }, [id])

  useEffect(() => {
    if (mode !== "window" || away || window.name === NOTICE_POPUP_WINDOW_NAME) return
    if (readNoticePopupDismissedId() === id || noticePopupClosedThisVisit(id)) return

    function openNotice() {
      const popup = window.open(NOTICE_POPUP_PATH, NOTICE_POPUP_WINDOW_NAME, noticePopupFeatures())
      if (!popup) return false
      markNoticePopupOpened(id)
      popup.focus()
      return true
    }

    if (openNotice()) return

    function onGesture() {
      if (openNotice()) window.removeEventListener("pointerdown", onGesture)
    }
    window.addEventListener("pointerdown", onGesture)
    return () => window.removeEventListener("pointerdown", onGesture)
  }, [away, id, mode])

  if (mode !== "layer" || hidden || away) return null

  function dismiss() {
    persistNoticePopupDismissed(id)
    // 서버가 다음 방문부터 아예 그리지 않게 쿠키로도 남긴다
    document.cookie = `${NOTICE_DISMISSED_COOKIE}=${encodeURIComponent(id)}; path=/; max-age=31536000; samesite=lax`
    setHidden(true)
  }

  return (
    <aside aria-label={t("mega.community.notice")} className="border-b bg-[hsl(var(--lux-sand))]">
      <div className="theme-w-header mx-auto flex max-w-6xl items-center gap-2 px-5 lg:px-12">
        <Link href={href} className="group flex min-h-11 min-w-0 flex-1 items-center gap-3 text-sm">
          <span className="shrink-0 font-semibold text-primary">{t("mega.community.notice")}</span>
          <span className="truncate group-hover:underline">{title}</span>
          <ArrowRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
        </Link>
        <button type="button" onClick={dismiss} aria-label={t("noticePopup.dontShow")} className="-mr-3 inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-muted-foreground hover:text-foreground">
          <X className="size-4" aria-hidden />
        </button>
      </div>
    </aside>
  )
}
