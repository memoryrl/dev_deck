export type BriefingItem = {
  title: string
  href: string
  summary: string
  source: string
  time: string
  image: string | null
}

export type Briefing = {
  notes: string[]
  weather: string
  sections: { title: string; items: BriefingItem[] }[]
  /** 마지막 목록 뒤에 남은 본문(HTML) */
  outro: string
}

const LIST_RE = /<(ol|ul)\b[^>]*>([\s\S]*?)<\/\1>/gi
const WEATHER_RE = /^(?:오늘(?:의)?\s*)?날씨\s*[:：]\s*/
const MIN_ITEMS = 3

/**
 * "구역 제목 → 번호 목록(제목 링크 — 요약 (언론사, 시각))" 꼴의 뉴스 글을 나눈다.
 * 하나라도 꼴이 다르면 null을 돌려준다. 그때는 원래 본문을 그대로 보여 줘서 내용이 빠지지 않게 한다.
 * html은 sanitizeRichHtml을 거친 값이어야 한다.
 */
export function parseNewsBriefing(html: string, toText: (html: string) => string): Briefing | null {
  const notes: string[] = []
  const sections: Briefing["sections"] = []
  let weather = ""
  let cursor = 0

  for (const list of html.matchAll(LIST_RE)) {
    const gap = html.slice(cursor, list.index)
    cursor = list.index + list[0].length
    if (/<(a|img|table|pre|figure)\b/i.test(gap)) return null

    const lines = gap.split(/<br\s*\/?>|<\/(?:p|h[1-6]|div|blockquote)>/i).map(toText).filter(Boolean)
    const title = lines.pop()
    // 제목 없는 첫 목록이나, 날씨 줄 바로 뒤의 목록은 구역을 알 수 없다.
    if (!title || WEATHER_RE.test(title)) return null
    for (const line of lines) {
      if (!weather && WEATHER_RE.test(line)) weather = line.replace(WEATHER_RE, "")
      else notes.push(line)
    }

    const items = parseItems(list[2], toText)
    if (!items) return null
    sections.push({ title, items })
  }

  if (sections.reduce((sum, section) => sum + section.items.length, 0) < MIN_ITEMS) return null
  return { notes, weather, sections, outro: html.slice(cursor).trim() }
}

function parseItems(listHtml: string, toText: (html: string) => string) {
  if (/<(ol|ul|table|pre)\b/i.test(listHtml)) return null
  const items: BriefingItem[] = []
  for (const [, body] of listHtml.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)) {
    const images = [...body.matchAll(/<img\b[^>]*?\ssrc="([^"]+)"/gi)]
    const links = [...body.matchAll(/<a\b[^>]*?\shref="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)].filter((link) => toText(link[2]))
    if (links.length !== 1 || images.length > 1) return null

    const [link] = links
    if (toText(body.slice(0, link.index))) return null
    const rest = toText(body.slice(link.index + link[0].length)).replace(/^[—–:-]\s*/, "")
    const meta = rest.match(/\(([^()]+)\)$/)
    const [source = "", ...time] = meta ? meta[1].split(/,\s*/) : []
    const image = images[0]?.[1].replace(/&amp;/g, "&") ?? ""
    items.push({
      title: toText(link[2]),
      href: link[1].replace(/&amp;/g, "&"),
      summary: meta ? rest.slice(0, meta.index).trim() : rest,
      source: source.trim(),
      time: time.join(", "),
      // 운영 CSP가 https 이미지만 허용한다.
      image: image.startsWith("https://") ? image : null,
    })
  }
  return items.length ? items : null
}
