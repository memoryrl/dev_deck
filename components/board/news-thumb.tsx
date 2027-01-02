"use client"

import { useState } from "react"
import { cn } from "@/lib/utils"

/** 외부 언론사 이미지. 불러오지 못하면 자리째 숨긴다. */
export function NewsThumb({ src, className }: { src: string; className?: string }) {
  const [failed, setFailed] = useState(false)
  if (failed) return null
  return (
    <div className={cn("shrink-0 overflow-hidden rounded-lg bg-muted", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        // 하이드레이션 전에 이미 실패한 이미지는 onError가 오지 않는다.
        ref={(img) => {
          if (img?.complete && img.naturalWidth === 0) setFailed(true)
        }}
        src={src}
        alt=""
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="size-full object-cover"
      />
    </div>
  )
}
