import { CloudSun } from "lucide-react"
import { NewsThumb } from "@/components/board/news-thumb"
import { RichContent } from "@/components/editor/rich-content"
import { contentToEditorHtml, plainTextFromContent, sanitizeRichHtml } from "@/lib/content"
import { parseNewsBriefing, type BriefingItem } from "@/lib/news/briefing"
import { cn } from "@/lib/utils"

/** 뉴스 브리핑 글을 구역별 카드로 보여 준다. 꼴이 다른 글은 일반 본문으로 보여 준다. */
export function NewsBriefing({ content, sectionsLabel }: { content: string; sectionsLabel: string }) {
  const briefing = parseNewsBriefing(sanitizeRichHtml(contentToEditorHtml(content)), plainTextFromContent)
  if (!briefing) return <RichContent content={content} variant="article" />
  const { notes, weather, sections, outro } = briefing

  return (
    // 글자 크기는 모두 em이라 본문 크기 조절을 그대로 따른다.
    <div className="space-y-10 text-[calc(1rem*var(--article-font-scale,1))]">
      <div className="space-y-4">
        {notes.map((note, index) => (
          <p key={index} className="text-[0.9375em] leading-relaxed text-muted-foreground">
            {note}
          </p>
        ))}
        {weather ? (
          <div className="flex items-start gap-4 rounded-xl bg-[hsl(var(--lux-sand))] p-5">
            <CloudSun aria-hidden className="size-8 shrink-0 text-primary" strokeWidth={1.75} />
            <p className="leading-relaxed">{weather}</p>
          </div>
        ) : null}
        {sections.length > 1 ? (
          <nav aria-label={sectionsLabel} className="flex flex-wrap gap-2">
            {sections.map((section, index) => (
              <a
                key={index}
                href={`#news-${index + 1}`}
                className="rounded-full border bg-card px-4 py-2 text-[0.875em] font-semibold transition-colors hover:border-primary hover:text-primary"
              >
                {section.title}
              </a>
            ))}
          </nav>
        ) : null}
      </div>

      {sections.map((section, index) => (
        <section key={index} id={`news-${index + 1}`} aria-labelledby={`news-${index + 1}-title`} className="scroll-mt-24">
          <h2
            id={`news-${index + 1}-title`}
            className="border-b-2 border-foreground pb-3 font-display text-[1.5em] font-bold leading-tight tracking-tight"
          >
            {section.title}
          </h2>
          <ol className="grid md:grid-cols-2 md:gap-x-10">
            {section.items.map((item, order) => (
              <NewsItem key={order} item={item} order={order + 1} />
            ))}
          </ol>
        </section>
      ))}

      {outro ? <RichContent content={outro} variant="article" /> : null}
    </div>
  )
}

function NewsItem({ item, order }: { item: BriefingItem; order: number }) {
  const lead = order === 1
  return (
    <li
      className={cn(
        // 마지막 줄에 하나만 남으면 두 칸을 다 쓴다.
        "group relative flex gap-4 border-b py-5 md:[&:last-child:nth-child(even)]:col-span-2",
        lead && "md:col-span-2 md:gap-8 md:py-7",
        lead && item.image && "flex-col-reverse md:flex-row-reverse md:items-center"
      )}
    >
      <div className="flex min-w-0 flex-1 gap-4">
        <span
          aria-hidden
          className={cn(
            "shrink-0 font-display font-bold leading-none tabular-nums",
            lead ? "w-[0.92em] text-[2.25em] text-primary" : "w-[1.5em] pt-[0.1em] text-[1.375em]",
            !lead && (order <= 3 ? "text-primary" : "text-muted-foreground")
          )}
        >
          {order}
        </span>
        <div className="min-w-0 flex-1">
          <h3
            className={cn(
              "break-keep font-bold leading-snug [overflow-wrap:anywhere]",
              lead ? "text-[1.25em] md:text-[1.625em]" : "text-[1.0625em]"
            )}
          >
            {/* after로 링크 영역을 항목 전체로 넓힌다. */}
            <a
              href={item.href}
              target="_blank"
              rel="noopener noreferrer"
              className="after:absolute after:inset-0 group-hover:text-primary group-hover:underline"
            >
              {item.title}
            </a>
          </h3>
          {item.summary ? (
            <p className={cn("mt-2 leading-relaxed text-muted-foreground", lead ? "text-[1em]" : "text-[0.9375em]")}>
              {item.summary}
            </p>
          ) : null}
          {item.source || item.time ? (
            <p className="mt-2.5 flex flex-wrap gap-x-2 text-[0.8125em] text-muted-foreground">
              {item.source ? <span className="font-semibold text-foreground">{item.source}</span> : null}
              {item.time ? <span>{item.time}</span> : null}
            </p>
          ) : null}
        </div>
      </div>
      {item.image ? (
        <NewsThumb src={item.image} className={lead ? "aspect-video w-full md:w-[42%]" : "size-24 sm:size-28"} />
      ) : null}
    </li>
  )
}
