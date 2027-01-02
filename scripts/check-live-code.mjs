// 프롬프트 본문에서 실행할 코드를 골라내는 규칙 검사: node scripts/check-live-code.mjs
import assert from "node:assert/strict"
import { extractLiveCode } from "../lib/embeds/live-code.ts"

const fence = (code) => "설명\n```tsx\n" + code + "\n```\n끝"
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
const good = "'use client';\nimport * as React from 'react';\nexport default function A() {\n  const f = (n: number) => n && `&lt;${n}`;\n  return <b>{f(1)}</b>;\n}"
const demo = "import A from '@/components/ui/A';\nexport default function Demo() { return <A />; }"

const run = (code) => {
  const module = { exports: {} }
  new Function("require", "module", "exports", code)(() => ({ jsx: (t, p) => [t, p.children] }), module, module.exports)
  return module.exports.default()
}

assert.deepEqual(run(extractLiveCode(fence(good) + fence(demo))), ["b", "&lt;1"])
assert.deepEqual(run(extractLiveCode(`<pre><code class="language-plaintext">${esc(fence(good))}</code></pre>`)), ["b", "&lt;1"])
assert.equal(extractLiveCode(fence(demo)), null, "react 외 패키지")
assert.equal(extractLiveCode(fence("import {\n  a\n} from 'three'\nexport default () => <b/>")), null, "여러 줄 import")
assert.equal(extractLiveCode(fence("export default function ( {")), null, "문법 오류")
assert.equal(extractLiveCode("<p>그냥 글</p>"), null)
console.log("live-code ok")
