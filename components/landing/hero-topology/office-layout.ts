import type { DeskKind, TopologyModuleNode } from "@/lib/landing/topology-modules"

// 사무실 배치와 고정 시점 계산. three.js에 기대지 않는 순수 함수라, 3D가 뜨기 전(서버 렌더링된
// 포스터 위)에도 같은 식으로 책상 라벨 위치를 잡을 수 있다.
//
// 좌표: 방 중심이 원점, +X는 뒷벽을 따라 오른쪽, +Z는 관객 쪽. 왼쪽 벽(창·문)은 x = -HALF_W,
// 뒷벽(로고·커피 코너)은 z = -halfD.

export type Vec3 = [number, number, number]

export const HALF_W = 6
export const WALL_H = 2.8
export const WALL_T = 0.16
export const SEATS_PER_ROW = 4
export const DESK_W = 2.2
export const DESK_D = 0.95
export const DESK_H = 0.82
export const LEAD_DESK_W = 2.7
/** 로봇이 의자에 앉았을 때 발(루트)의 높이 — 의자 좌면 0.58에서 다리 길이를 뺀 값 */
export const SEATED_Y = 0.12

const ROW_SPACING = 3
const SEAT_X = [-3.95, -1.1, 1.75, 4.6]
/** 뒷벽에서 첫 줄 책상 중심까지 */
const FIRST_ROW = 4.55
const BASE_DEPTH = 8.2
/** 책상 중심 기준 로봇 의자 위치. 왼쪽에 둔 대표 소품이 보이도록 책상마다 조금씩 비켜 앉는다 */
const CHAIR_X: Record<DeskKind, number> = { prompt: -0.42, career: 0.02, games: -0.14, community: 0.04, admin: 0 }
const CHAIR_Z = 0.8
/** 앉은 로봇의 몸 방향. 0이면 -Z(모니터), 음수면 +X 쪽으로 튼다 */
export const SEAT_YAW = -0.38

/** 홈 시점 — 방위각은 +Z에서 +X 쪽으로, 고도는 수평에서 위로 잰다 */
const AZIMUTH = Math.asin(0.6)
const ELEVATION = Math.asin(0.545)
/** 방 축을 중심으로 돌아야 하므로 시선 높이로만 화면 상하 균형을 맞춘다 */
const TARGET_Y = 1.7
export const FRAME_RATIO = 3 / 2
/** 회전할 때 모서리가 잘리지 않게 캔버스가 3:2 프레임 위아래로 더 차지하는 비율(양쪽 합) */
export const OVERSCAN = 0.16

export type Seat = {
  /** 책상 중심(바닥) */
  desk: Vec3
  /** 의자·로봇 위치(바닥) */
  chair: Vec3
  yaw: number
  lead: boolean
}

export type OfficeLayout = ReturnType<typeof computeLayout>

export function computeLayout(modules: Pick<TopologyModuleNode, "id" | "isLead" | "kind">[]) {
  const members = modules.filter((module) => !module.isLead)
  const rows = Math.max(1, Math.ceil(members.length / SEATS_PER_ROW))
  const halfD = (BASE_DEPTH + (rows - 1) * ROW_SPACING) / 2
  const minZ = -halfD
  const rowZ = (row: number) => minZ + FIRST_ROW + row * ROW_SPACING

  const seats = new Map<string, Seat>()
  for (const lead of modules.filter((module) => module.isLead)) {
    seats.set(lead.id, { desk: [0, 0, minZ + 0.82], chair: [-0.25, 0, minZ + 1.7], yaw: SEAT_YAW, lead: true })
  }
  members.forEach((module, index) => {
    const x = SEAT_X[index % SEATS_PER_ROW]
    const z = rowZ(Math.floor(index / SEATS_PER_ROW))
    seats.set(module.id, { desk: [x, 0, z], chair: [x + CHAIR_X[module.kind], 0, z + CHAIR_Z], yaw: SEAT_YAW, lead: false })
  })

  const spanX = 2 * (Math.cos(AZIMUTH) * HALF_W + Math.sin(AZIMUTH) * halfD) + 0.55
  return {
    seats,
    rows,
    rowZ,
    halfD,
    minZ,
    maxZ: halfD,
    doorZ: minZ + 6.45,
    target: [0, TARGET_Y, 0] as Vec3,
    /** 홈 시점에서 방 전체가 차지하는 가로 월드 길이 */
    spanX,
  }
}

/** 홈 시점에서 시선 목표 → 카메라 방향(단위 벡터) */
export const HOME_DIRECTION: Vec3 = [
  Math.sin(AZIMUTH) * Math.cos(ELEVATION),
  Math.sin(ELEVATION),
  Math.cos(AZIMUTH) * Math.cos(ELEVATION),
]

/** 주어진 캔버스 크기에 방 전체가 들어오는 직교 카메라 배율(px / 월드 유닛) */
export function homeZoom(layout: Pick<OfficeLayout, "spanX">, width: number, height: number) {
  return Math.min(width / layout.spanX, height / (layout.spanX / FRAME_RATIO))
}

/** 로봇 머리 위 라벨 연결점(월드) */
export function labelAnchor(seat: Seat): Vec3 {
  return [seat.chair[0], SEATED_Y + 1.86, seat.chair[2]]
}

/** 3:2 프레임(+오버스캔) 안에서 월드 좌표가 놓이는 자리(%). 포스터 위 라벨의 초기 위치로 쓴다 */
export function projectHome(layout: Pick<OfficeLayout, "spanX" | "target">, [x, y, z]: Vec3) {
  const right = Math.cos(AZIMUTH) * x - Math.sin(AZIMUTH) * z
  const down =
    (Math.sin(AZIMUTH) * x + Math.cos(AZIMUTH) * z) * Math.sin(ELEVATION) -
    (y - layout.target[1]) * Math.cos(ELEVATION)
  const canvasH = (layout.spanX / FRAME_RATIO) * (1 + OVERSCAN)
  return { left: 50 + (right / layout.spanX) * 100, top: 50 + (down / canvasH) * 100 }
}

/** 관객 쪽 오른쪽 모서리를 비스듬히 잘라 낸 바닥 외곽선(월드 x, z). grow만큼 바깥으로 넓힌다 */
export function floorOutline(layout: Pick<OfficeLayout, "halfD">, grow = 0): [number, number][] {
  const x = HALF_W + grow
  const z = layout.halfD + grow
  const cut = grow * 0.45
  return [
    [-x, -z],
    [x, -z],
    [x, layout.halfD - 1.95 + cut],
    [HALF_W - 2.6 + cut, z],
    [-x, z],
  ]
}
