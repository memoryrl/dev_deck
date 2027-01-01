import { Suspense } from "react"
import Link from "next/link"
import { ArrowRight, ArrowUpRight } from "lucide-react"
import { HeroSection } from "@/components/landing/hero-topology/hero-section"
import { HomeSections } from "@/components/landing/home-sections"
import { HomeLandingSkeleton } from "@/components/layout/skeletons"
import { Button } from "@/components/ui/button"
import { getHomeLandingData } from "@/lib/landing/home"
import { getT } from "@/lib/i18n/dictionary"
import { buildLandingTopology } from "@/lib/landing/topology"

export default function HomePage() {
  return (
    <main id="main-content" tabIndex={-1} data-aos-skip className="flex-1 focus:outline-none">
      {/* 소개 문구는 메뉴 데이터를 기다리지 않고 바로 그린다. 자리 크기가 같아 사무실이 늦게 와도 밀리지 않는다 */}
      <section>
        <Suspense fallback={<HeroFallback />}>
          <HeroSectionResolved />
        </Suspense>
      </section>

      <Suspense fallback={<HomeLandingSkeleton />}>
        <HomeLanding />
      </Suspense>
    </main>
  )
}

async function HeroSectionResolved() {
  const topology = await buildLandingTopology()
  return (
    <HeroSection topology={topology}>
      <HeroCopy />
    </HeroSection>
  )
}

function HeroFallback() {
  return (
    <div className="mx-auto max-w-[86rem] px-5 pb-10 pt-9 lg:px-12 lg:pb-9 lg:pt-12">
      <div className="grid gap-x-8 gap-y-8 lg:grid-cols-[2fr_3fr] lg:items-center xl:grid-cols-[38fr_62fr]">
        <div className="min-w-0">
          <HeroCopy />
        </div>
        <div className="min-w-0">
          <div className="-mx-5 aspect-[3/2] lg:mx-0" />
          <div className="mt-3 h-[10.5rem] sm:h-[6.5rem] lg:h-[10.5rem] xl:mt-0 xl:h-11" />
        </div>
      </div>
    </div>
  )
}

async function HeroCopy() {
  const { t } = await getT()
  return (
    <>
      <p className="hidden items-center gap-8 text-[0.9375rem] font-semibold text-primary after:h-0.5 after:w-10 after:bg-current lg:flex">{t("landing.kicker")}</p>
      <h1 className="whitespace-pre-line break-keep text-[2.125rem] font-extrabold leading-[2.625rem] tracking-[-0.03em] lg:mt-7 lg:text-[2.5rem] lg:leading-[3.125rem] xl:text-[3.375rem] xl:leading-[4rem]">
        {t("landing.headline")}
      </h1>
      <p className="mt-4 max-w-[23rem] break-keep text-[1.0625rem] leading-7 text-muted-foreground lg:mt-6">
        <span className="lg:hidden">{t("landing.ledeShort")}</span>
        <span className="hidden lg:inline">{t("landing.lede")}</span>
      </p>
      <div className="mt-6 flex flex-wrap items-center gap-2 lg:mt-9 lg:gap-3">
        <Button asChild className="h-12 rounded-xl px-6 text-base font-semibold lg:h-[3.375rem] lg:gap-5">
          <Link href="/work">
            {t("landing.viewCareer")}
            <ArrowUpRight aria-hidden />
          </Link>
        </Button>
        <Button asChild variant="ghost" className="h-12 rounded-xl px-4 text-base font-semibold lg:h-[3.375rem]">
          <Link href="/b/prompts">
            {t("landing.viewPrompts")}
            <ArrowRight aria-hidden />
          </Link>
        </Button>
      </div>
    </>
  )
}

async function HomeLanding() {
  return <HomeSections data={await getHomeLandingData()} />
}
