import Link from "next/link"
import type { ReactNode } from "react"
import { ArrowRight, ArrowUpRight, ChevronRight, Star } from "lucide-react"
import { SteamCover } from "@/components/steam/steam-cover"
import { getT } from "@/lib/i18n/dictionary"
import { formatBoardDate } from "@/lib/i18n/format"
import type { HomeLandingData } from "@/lib/landing/home"
import { steamCoverSources } from "@/lib/steam/images"
import { cn, formatPlaytime } from "@/lib/utils"

const container = "mx-auto max-w-[86rem] px-5 lg:px-12"

function SectionHeading({ id, title, count, href, more }: { id?: string; title: string; count?: string; href: string; more: string }) {
  return (
    <div id={id} className="flex scroll-mt-28 items-end justify-between gap-4">
      <h2 className="break-keep text-2xl font-bold tracking-[-0.02em] lg:text-[2rem] lg:leading-10">
        {title}
        {count ? <span className="ml-2.5 align-middle text-sm font-medium tracking-normal text-muted-foreground">{count}</span> : null}
      </h2>
      <Link href={href} className="inline-flex min-h-11 shrink-0 items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground lg:text-[0.9375rem]">
        {more}
        <ArrowRight className="size-4" aria-hidden />
      </Link>
    </div>
  )
}

/** 화면을 공개할 수 없는 작업은 실제 구조만 흐름도로 다시 그려 보여 준다 */
function Flow({ steps, caption, tone }: { steps: { title: string; detail: ReactNode }[]; caption: string; tone: string }) {
  return (
    <figure className="mt-8">
      <ol className="flex flex-col gap-2 rounded-2xl bg-card/80 p-3 sm:flex-row sm:items-stretch sm:p-4">
        {steps.map((step, index) => (
          <li key={step.title} className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
            <span className="flex h-full w-full flex-col rounded-xl border bg-card p-4 text-card-foreground">
              <span className="text-[0.9375rem] font-semibold">{step.title}</span>
              <span className="mt-2 text-sm leading-6 text-muted-foreground">{step.detail}</span>
            </span>
            {index < steps.length - 1 ? <ChevronRight aria-hidden className={cn("size-5 shrink-0 rotate-90 self-center sm:rotate-0", tone)} /> : null}
          </li>
        ))}
      </ol>
      <figcaption className="mt-3 text-sm text-muted-foreground">{caption}</figcaption>
    </figure>
  )
}

function WorkCard({
  href,
  eyebrow,
  title,
  problem,
  scope,
  scopeLabel,
  className,
  tone,
  children,
}: {
  href: string
  eyebrow: string
  title: string
  problem: string
  scope: string
  scopeLabel: string
  className: string
  tone: string
  children: ReactNode
}) {
  return (
    <article className={cn("relative rounded-2xl p-6 lg:p-8", className)}>
      <p className={cn("text-sm font-semibold", tone)}>{eyebrow}</p>
      <h3 className="mt-3 pr-10 text-xl font-bold tracking-[-0.02em] lg:text-[1.625rem] lg:leading-9">
        {/* 카드 전체를 누를 수 있게 링크 영역을 넓힌다 */}
        <Link href={href} className="after:absolute after:inset-0 after:rounded-2xl hover:underline focus-visible:outline-none focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-ring">
          {title}
        </Link>
      </h3>
      <ArrowUpRight aria-hidden className={cn("absolute right-6 top-8 size-6 lg:right-8 lg:top-10", tone)} />
      <p className="mt-3 break-keep text-[1.0625rem] leading-7">{problem}</p>
      <p className="mt-3 break-keep text-[0.9375rem] leading-7 text-muted-foreground">
        <span className="font-semibold text-foreground">{scopeLabel}</span> {scope}
      </p>
      {children}
    </article>
  )
}

export async function HomeSections({ data }: { data: HomeLandingData }) {
  const { t } = await getT()
  const { works, posts, prompt, reviews } = data
  const count = (value: number) => (value > 0 ? t("home.count", { count: value }) : undefined)
  const records = posts.length > 0 || prompt

  return (
    <>
      <section className="border-t bg-card py-12 lg:py-16">
        <div className={container}>
          <SectionHeading id="work" title={t("home.works")} href="/work" more={t("home.worksMore")} />
          <div className="mt-6 grid gap-5 lg:mt-8 lg:grid-cols-2 lg:gap-6">
            <WorkCard
              href={works.uploader}
              eyebrow="01 / PRODUCT"
              title="X-Free Uploader"
              problem={t("home.uploaderProblem")}
              scope={t("home.uploaderScope")}
              scopeLabel={t("home.scope")}
              className="bg-[#e7eeff] dark:bg-[#1a2c55]"
              tone="text-[#1d44b0] dark:text-[#93b5ff]"
            >
              <Flow
                tone="text-[#1d44b0] dark:text-[#93b5ff]"
                caption={t("home.flowCaption")}
                steps={[
                  { title: t("home.uploaderStep1"), detail: t("home.uploaderStep1Detail") },
                  {
                    title: t("home.uploaderStep2"),
                    detail: (
                      <span aria-label={t("home.uploaderStep2Detail")} role="img" className="flex h-6 items-center gap-1">
                        {Array.from({ length: 6 }, (_, index) => (
                          <span key={index} className={cn("h-3 flex-1 rounded-[3px]", index < 4 ? "bg-[#1649d8] dark:bg-[#93b5ff]" : "bg-border")} />
                        ))}
                      </span>
                    ),
                  },
                  { title: t("home.uploaderStep3"), detail: "Java · PHP · ASP.NET" },
                ]}
              />
            </WorkCard>
            <WorkCard
              href={works.platform}
              eyebrow="02 / PLATFORM"
              title="GLOW Platform"
              problem={t("home.platformProblem")}
              scope={t("home.platformScope")}
              scopeLabel={t("home.scope")}
              className="bg-[#e6f3ef] dark:bg-[#16383a]"
              tone="text-[#17664b] dark:text-[#7fd6b2]"
            >
              <Flow
                tone="text-[#17664b] dark:text-[#7fd6b2]"
                caption={t("home.flowCaption")}
                steps={[
                  { title: t("home.platformStep1"), detail: t("home.platformStep1Detail") },
                  { title: t("home.platformStep2"), detail: t("home.platformStep2Detail") },
                  { title: t("home.platformStep3"), detail: t("home.platformStep3Detail") },
                ]}
              />
            </WorkCard>
          </div>
        </div>
      </section>

      {records ? (
        <section className="border-t py-12 lg:py-16">
          <div className={cn(container, "grid gap-12 lg:grid-cols-2 lg:gap-16")}>
            {posts.length > 0 ? (
              <div className="min-w-0">
                <SectionHeading id="career" title={t("home.records")} count={count(data.postCount)} href="/work" more={t("home.viewAll")} />
                <ul className="mt-4 divide-y border-y">
                  {posts.map((post) => (
                    <li key={post.id}>
                      <Link href={`/work/${post.id}`} className="group flex min-h-[4.5rem] flex-col justify-center gap-1 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
                        <span className="break-keep text-[1.0625rem] font-semibold leading-7 group-hover:underline">{post.title}</span>
                        <time dateTime={post.at} className="shrink-0 text-sm tabular-nums text-muted-foreground">
                          {formatBoardDate(post.at)}
                        </time>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {prompt ? (
              <div className="min-w-0">
                <SectionHeading id="prompts" title="AI Prompt" count={count(data.promptCount)} href="/b/prompts" more={t("home.viewAll")} />
                <article className="relative mt-4 overflow-hidden rounded-2xl border bg-card">
                  <div className="p-5 lg:p-6">
                    <h3 className="break-keep text-lg font-bold leading-7">
                      <Link href={prompt.href} className="after:absolute after:inset-0 after:rounded-2xl hover:underline">
                        {prompt.title}
                      </Link>
                    </h3>
                    {prompt.example ? (
                      <div className="mt-4 rounded-xl bg-muted p-4">
                        <p className="text-sm font-semibold">{t("home.promptInput")}</p>
                        <p className="mt-1.5 line-clamp-4 break-words text-sm leading-6 text-muted-foreground">{prompt.example}</p>
                      </div>
                    ) : null}
                  </div>
                  {prompt.thumbnailUrl ? (
                    <figure className="border-t">
                      <figcaption className="px-5 pt-4 text-sm font-semibold lg:px-6">{t("home.promptResult")}</figcaption>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={prompt.thumbnailUrl} alt={t("home.promptResultAlt", { title: prompt.title })} loading="lazy" referrerPolicy="no-referrer" className="mt-3 aspect-[5/2] w-full object-cover object-top" />
                    </figure>
                  ) : null}
                </article>
              </div>
            ) : null}
          </div>
        </section>
      ) : null}

      <section className="border-t bg-card py-12 lg:py-16">
        <div className={container}>
          {reviews.length > 0 ? (
            <>
              <SectionHeading id="games" title={t("home.games")} count={count(data.reviewCount)} href="/games" more={t("home.viewAll")} />
              {data.gameCount > 0 ? (
                <p className="mt-1 text-[0.9375rem] text-muted-foreground">
                  {t("home.library", { games: data.gameCount, time: formatPlaytime(data.playtimeMinutes) })}
                </p>
              ) : null}
              <ul className="mt-6 grid gap-6 sm:grid-cols-3">
                {reviews.map((review) => (
                  <li key={review.appId}>
                    <Link href={`/games/${review.appId}`} className="group flex gap-4 sm:block">
                      <SteamCover src={steamCoverSources(review.appId)} appId={review.appId} className="aspect-[460/215] w-36 shrink-0 self-start overflow-hidden rounded-xl sm:w-full sm:rounded-2xl" />
                      <span className="block min-w-0 sm:mt-3">
                        <span className="flex items-start justify-between gap-3 font-semibold">
                          <span className="min-w-0 break-keep group-hover:underline">{review.title}</span>
                          <span className="inline-flex shrink-0 items-center gap-1 text-sm tabular-nums">
                            <Star className="size-3.5 fill-current" aria-hidden />
                            {review.rating}
                          </span>
                        </span>
                        <span className="mt-1 line-clamp-2 text-[0.9375rem] leading-6 text-muted-foreground">{review.text}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          <div className={cn("flex flex-wrap items-center gap-x-6 gap-y-1 text-[0.9375rem]", reviews.length > 0 && "mt-10 border-t pt-5")}>
            <span className="font-semibold">{t("mega.community.label")}</span>
            {[
              { href: "/b/notice", label: t("mega.community.notice") },
              { href: "/b/news", label: t("mega.community.news") },
              { href: "/b/free", label: t("mega.community.free") },
            ].map((link) => (
              <Link key={link.href} href={link.href} className="inline-flex min-h-11 items-center gap-1.5 text-muted-foreground hover:text-foreground">
                {link.label}
                <ArrowRight className="size-4" aria-hidden />
              </Link>
            ))}
          </div>
        </div>
      </section>
    </>
  )
}
