import { cookies } from "next/headers"
import { NoticeBar } from "@/components/layout/notice-popup"
import { PublicHeaderNav } from "@/components/layout/public-header-nav"
import { accessRoleOf } from "@/lib/access"
import { sessionUserView } from "@/lib/auth/session-user"
import { currentViewer } from "@/lib/boards/access"
import { getNoticePopupPost } from "@/lib/boards/community"
import { NOTICE_DISMISSED_COOKIE, parseNoticePopupMode } from "@/lib/boards/notice-popup-window"
import { listAdminMenus } from "@/lib/menus/admin"
import { listNavMenus } from "@/lib/menus/public"
import { getSiteSettings } from "@/lib/site/settings"

export async function PublicHeader() {
  const viewer = await currentViewer()
  const account = viewer.user ? sessionUserView(viewer.user) : null
  const role = accessRoleOf(viewer.user)
  const [navNodes, adminMenus, notice, settings, jar] = await Promise.all([
    listNavMenus("header", role),
    account?.isOwner ? listAdminMenus() : Promise.resolve([]),
    getNoticePopupPost().catch(() => null),
    getSiteSettings(),
    cookies(),
  ])

  return (
    <>
      <header className="fixed inset-x-0 top-0 z-50 overflow-visible">
        <PublicHeaderNav account={account} navNodes={navNodes} adminMenus={adminMenus} />
      </header>
      <div className="h-14 shrink-0 lg:h-[4.75rem]" aria-hidden />
      {/* 공지는 헤더와 함께 내려보내 나중에 끼어들며 화면을 밀지 않게 한다 */}
      {notice && jar.get(NOTICE_DISMISSED_COOKIE)?.value !== notice.id ? (
        <NoticeBar id={notice.id} title={notice.title} href={notice.href} mode={parseNoticePopupMode(settings.noticePopupMode)} />
      ) : null}
    </>
  )
}
