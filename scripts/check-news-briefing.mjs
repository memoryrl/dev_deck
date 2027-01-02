// node scripts/check-news-briefing.mjs — 뉴스 글을 카드로 나누는 규칙이 깨지면 실패한다
import assert from "node:assert"
import { contentToEditorHtml, plainTextFromContent, sanitizeRichHtml } from "../lib/content.ts"
import { parseNewsBriefing } from "../lib/news/briefing.ts"

const parse = (md) => parseNewsBriefing(sanitizeRichHtml(contentToEditorHtml(md)), plainTextFromContent)

const result = parse(`1월 2일 아침 뉴스 브리핑
오늘 날씨: 맑음, 영하 9도

국내 TOP 10

1. [수출 (종합) "최대"](https://a.com/1?x=1&y=2) — 반도체가 (크게) 늘었어요. (서울경제, 1월 1일 09:32)
2. ![](https://img.com/2.jpg) [둘째](https://a.com/2) — 요약 (연합뉴스, 1월 1일)
3. [셋째](https://a.com/3)

## 해외 TOP 10

1. [넷째](https://a.com/4) — 요약만 있음

맺음말`)
assert.deepEqual(result.notes, ["1월 2일 아침 뉴스 브리핑"])
assert.equal(result.weather, "맑음, 영하 9도")
assert.deepEqual(result.sections.map((s) => [s.title, s.items.length]), [["국내 TOP 10", 3], ["해외 TOP 10", 1]])
assert.deepEqual(result.sections[0].items[0], {
  title: '수출 (종합) "최대"',
  href: "https://a.com/1?x=1&y=2",
  summary: "반도체가 (크게) 늘었어요.",
  source: "서울경제",
  time: "1월 1일 09:32",
  image: null,
})
assert.equal(result.sections[0].items[1].image, "https://img.com/2.jpg")
assert.equal(result.sections[0].items[2].summary, "")
assert.match(result.outro, /맺음말/)

// 꼴이 다르면 내용을 빠뜨리지 말고 일반 본문으로 넘긴다.
assert.equal(parse("그냥 글입니다."), null)
assert.equal(parse("제목\n\n1. 링크 없는 항목\n2. 둘\n3. 셋"), null)
assert.equal(parse("제목\n\n1. [a](https://a.com) [b](https://b.com)\n2. [c](https://c.com)\n3. [d](https://d.com)"), null)
console.log("news briefing ok")
