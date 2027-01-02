"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"
import { Maximize2, RotateCcw } from "lucide-react"

/**
 * 프롬프트 본문의 컴포넌트를 격리된 iframe에서 실행한다. 사이트 쿠키·DOM에는 닿지 못한다.
 * 실행하지 못하면 children(등록된 이미지)을 보여 준다.
 */
export function LivePreview({ code, children }: { code: string; children?: ReactNode }) {
  const frame = useRef<HTMLIFrameElement>(null)
  const [run, setRun] = useState(0)
  const [failed, setFailed] = useState(false)
  const [canFullscreen, setCanFullscreen] = useState(false)

  useEffect(() => {
    setCanFullscreen(document.fullscreenEnabled)
    // 격리된 iframe은 origin이 없어 대상을 "*"로 둔다. 보내는 코드는 이미 공개된 본문이다.
    const send = () => frame.current?.contentWindow?.postMessage({ code }, "*")
    const onMessage = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow || event.data?.source !== "devdeck-live") return
      if (event.data.type === "ready") send()
      if (event.data.type === "error") setFailed(true)
    }
    window.addEventListener("message", onMessage)
    send() // iframe이 하이드레이션보다 먼저 떴으면 ready를 놓쳤을 수 있다
    return () => window.removeEventListener("message", onMessage)
  }, [code, run])

  if (failed) return children

  const button =
    "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 font-semibold transition-colors hover:bg-muted hover:text-foreground"
  return (
    <div className="mt-4 overflow-hidden rounded-2xl border bg-card">
      <iframe
        key={run}
        ref={frame}
        src="/live/react.html"
        title="예상 결과물 실행 화면"
        loading="lazy"
        sandbox="allow-scripts allow-downloads"
        allow="fullscreen"
        className="block h-[85svh] max-h-[812px] min-h-[620px] w-full bg-white md:aspect-[16/10] md:h-auto"
      />
      <div className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-1.5 text-xs text-muted-foreground">
        <span>실제로 동작하는 화면입니다. 직접 눌러 보세요.</span>
        <span className="flex gap-1">
          <button type="button" className={button} onClick={() => setRun((n) => n + 1)}>
            <RotateCcw className="size-3.5" aria-hidden />
            다시 실행
          </button>
          {canFullscreen ? (
            <button type="button" className={button} onClick={() => void frame.current?.requestFullscreen()}>
              <Maximize2 className="size-3.5" aria-hidden />
              전체 화면
            </button>
          ) : null}
        </span>
      </div>
    </div>
  )
}
