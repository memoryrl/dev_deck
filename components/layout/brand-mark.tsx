import { cn } from "@/lib/utils"

/** 뒤에 옅은 파랑, 앞에 남색 — 살짝 기울여 겹친 카드 두 장 */
function DeckGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" className={className} aria-hidden>
      <rect x="1.8" y="2.6" width="24" height="28.5" rx="5" transform="rotate(-9 13.8 16.8)" className="fill-[#8fb0ff]" />
      <rect x="8" y="4" width="26" height="29" rx="5.5" transform="rotate(8 21 18.5)" className="fill-foreground" />
      <path d="M15.6 13.4l10.4 1.45M14.9 19.4l7 1" className="stroke-background" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  )
}

export function BrandMark({
  wordmark = true,
  className,
  wordmarkClassName,
}: {
  wordmark?: boolean
  className?: string
  wordmarkClassName?: string
}) {
  return (
    <span className={cn("inline-flex items-center gap-3", className)}>
      <DeckGlyph className="size-8 shrink-0" />
      {wordmark ? (
        <span className={cn("font-display text-[1.375rem] font-bold leading-none tracking-tight lg:text-2xl", wordmarkClassName)}>DevDeck</span>
      ) : null}
    </span>
  )
}
