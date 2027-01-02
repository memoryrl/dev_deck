import { transform } from "sucrase"

const FENCE_RE = /```(?:tsx|jsx)[^\n]*\n([\s\S]*?)\n\s*```/g
const IMPORT_RE = /^\s*(?:import|export)\b[^;]*?\bfrom\s*["']([^"']+)["']|^\s*import\s*["']([^"']+)["']/gm

/** 편집기가 <pre><code>로 저장한 본문을 원래 코드 글자로 되돌린다. */
function toSource(content: string) {
  if (!/^\s*<[a-z]/i.test(content)) return content
  return content
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
}

/**
 * 프롬프트 본문의 ```tsx 블록 가운데 react만으로 도는 첫 컴포넌트를 CommonJS로 바꾼다.
 * 다른 패키지를 쓰거나 변환되지 않으면 null — 화면은 등록된 이미지를 그대로 보여 준다.
 */
export function extractLiveCode(content: string): string | null {
  for (const [, code] of toSource(content).matchAll(FENCE_RE)) {
    if (!/\bexport\s+default\b/.test(code)) continue
    if ([...code.matchAll(IMPORT_RE)].some((m) => (m[1] ?? m[2]) !== "react")) continue
    try {
      return transform(code, {
        transforms: ["typescript", "jsx", "imports"],
        jsxRuntime: "automatic",
        production: true,
      }).code
    } catch {
      return null
    }
  }
  return null
}
