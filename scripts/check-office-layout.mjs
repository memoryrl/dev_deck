// node scripts/check-office-layout.mjs — 라벨 위치·안내 경로가 기대는 배치 계산이 깨지면 실패한다
import assert from "node:assert"
import { computeLayout, HALF_W, homeZoom, labelAnchor, OVERSCAN, FRAME_RATIO, projectHome } from "../components/landing/hero-topology/office-layout.ts"

const kinds = ["prompt", "career", "games", "community"]
for (const count of [1, 4, 7]) {
  const members = Array.from({ length: count }, (_, i) => ({ id: `m${i}`, isLead: false, kind: kinds[i % 4] }))
  const layout = computeLayout([{ id: "lead", isLead: true, kind: "admin" }, ...members])
  assert.equal(layout.seats.size, count + 1)
  assert(layout.doorZ > layout.minZ && layout.doorZ < layout.maxZ, "문이 왼쪽 벽 안에 있어야 한다")
  const lefts = []
  for (const [id, seat] of layout.seats) {
    assert(Math.abs(seat.chair[0]) < HALF_W && Math.abs(seat.chair[2]) < layout.halfD, `${id} 의자가 방 밖`)
    const at = projectHome(layout, labelAnchor(seat))
    assert(at.left > 0 && at.left < 100 && at.top > 0 && at.top < 100, `${id} 라벨이 화면 밖`)
    if (!seat.lead) lefts.push(at.left)
  }
  const row = lefts.slice(0, 4)
  assert.deepEqual(row, [...row].sort((a, b) => a - b), "라벨은 왼쪽부터 메뉴 순서")
  const w = 780
  const h = (w / FRAME_RATIO) * (1 + OVERSCAN)
  assert(homeZoom(layout, w, h) * layout.spanX <= w + 1e-6, "방이 캔버스 폭을 넘지 않는다")
}
console.log("office layout ok")
