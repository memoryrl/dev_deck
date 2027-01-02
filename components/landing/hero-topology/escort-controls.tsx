"use client"

import { useState } from "react"
import { ArrowRight } from "lucide-react"
import { useI18n } from "@/components/i18n/i18n-provider"
import { isEscortHiddenToday, setEscortHiddenToday } from "@/lib/landing/escort-bus"

/** 안내 연출 하단: 오늘 그만 보기 체크박스와 바로 이동 버튼. 체크는 누르는 즉시 저장된다. */
export function EscortControls({ onSkip }: { onSkip: () => void }) {
  const { t } = useI18n()
  const [hidden, setHidden] = useState(isEscortHiddenToday)

  return (
    <div className="topology-escort-skip pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-x-1 rounded-3xl border bg-card px-2 text-sm text-card-foreground shadow-sm">
      <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 px-3">
        <input
          type="checkbox"
          checked={hidden}
          onChange={(event) => {
            setHidden(event.target.checked)
            setEscortHiddenToday(event.target.checked)
          }}
          className="size-4 accent-primary"
        />
        {t("landing.escortHideToday")}
      </label>
      <button
        type="button"
        onClick={onSkip}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 font-semibold hover:underline hover:underline-offset-4"
      >
        {t("landing.escortSkip")}
        <ArrowRight className="size-3.5" aria-hidden />
      </button>
    </div>
  )
}
