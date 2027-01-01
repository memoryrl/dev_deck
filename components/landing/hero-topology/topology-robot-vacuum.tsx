"use client"

import { useMemo, useRef } from "react"
import { useFrame } from "@react-three/fiber"
import { MathUtils, type Group } from "three"
import { KitMesh } from "@/components/landing/hero-topology/kit-mesh"
import { buildKit } from "@/components/landing/hero-topology/office-kit"
import { HALF_W, type OfficeLayout } from "@/components/landing/hero-topology/office-layout"

const SPEED = 0.72 // 월드 유닛/초 — 한 바퀴가 보이되 시선을 뺏지 않게
const RADIUS = 0.31
/** 책상 왼쪽 벽 쪽 좁은 통로. 책상 줄 옆을 지나 앞뒤 통로를 잇는다 */
const LEFT_LANE = -HALF_W + 0.54

type Point = [number, number]

/** 잘린 앞오른쪽 모서리를 포함해, 해당 z에서 진공 중심이 갈 수 있는 오른쪽 한계 */
function floorRight(layout: OfficeLayout, z: number, inset: number) {
  const cutStart = layout.halfD - 1.95
  let edge = HALF_W
  if (z > cutStart) {
    const t = Math.min(1, (z - cutStart) / 1.95)
    edge = HALF_W + t * (HALF_W - 2.6 - HALF_W)
  }
  return edge - inset
}

function pushPoint(points: Point[], x: number, z: number) {
  const last = points[points.length - 1]
  if (last && Math.hypot(last[0] - x, last[1] - z) < 0.04) return
  points.push([x, z])
}

/** 뒤 통로 → 책상 앞 통로 → 앞쪽 빈 바닥을 한 바퀴 도는 닫힌 경로 */
export function buildVacuumLoop(layout: OfficeLayout): Point[] {
  const points: Point[] = []
  const backZ = layout.minZ + 3.18
  const backLeft = -4.15
  const backRight = Math.min(5.15, floorRight(layout, backZ, 0.72))
  const frontZ = layout.maxZ - 0.95
  const frontLeft = -4.15
  const leftLaneMaxZ = layout.maxZ - 1.4

  pushPoint(points, backLeft, backZ)
  pushPoint(points, backRight, backZ)
  pushPoint(points, LEFT_LANE, backZ)

  for (let row = 0; row < layout.rows; row++) {
    const aisleZ = layout.rowZ(row) + 1.58
    if (aisleZ >= leftLaneMaxZ) continue
    const right = Math.min(5.2, floorRight(layout, aisleZ, 0.7))
    pushPoint(points, LEFT_LANE, aisleZ)
    pushPoint(points, right, aisleZ)
    pushPoint(points, LEFT_LANE, aisleZ)
  }

  pushPoint(points, LEFT_LANE, leftLaneMaxZ)
  pushPoint(points, frontLeft, leftLaneMaxZ)
  pushPoint(points, frontLeft, frontZ)
  pushPoint(points, floorRight(layout, frontZ, 0.78), frontZ)
  pushPoint(points, frontLeft, frontZ)
  pushPoint(points, LEFT_LANE, backZ)
  pushPoint(points, backLeft, backZ)
  return points
}

function pathLength(points: Point[]) {
  let length = 0
  for (let i = 0; i < points.length; i++) {
    const a = points[i]
    const b = points[(i + 1) % points.length]
    length += Math.hypot(b[0] - a[0], b[1] - a[1])
  }
  return length
}

function samplePath(points: Point[], distance: number) {
  const total = pathLength(points)
  let remain = ((distance % total) + total) % total
  for (let i = 0; i < points.length; i++) {
    const a = points[i]
    const b = points[(i + 1) % points.length]
    const span = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (span < 1e-4) continue
    if (remain <= span) {
      const t = remain / span
      const x = a[0] + (b[0] - a[0]) * t
      const z = a[1] + (b[1] - a[1]) * t
      return { x, z, yaw: Math.atan2(b[0] - a[0], b[1] - a[1]) }
    }
    remain -= span
  }
  const last = points[0]
  return { x: last[0], z: last[1], yaw: 0 }
}

/** 로봇청소기 — 사무실 바닥을 한 바퀴씩 천천히 돈다 */
export function TopologyRobotVacuum({ layout, calm }: { layout: OfficeLayout; calm: boolean }) {
  const group = useRef<Group>(null)
  const brush = useRef<Group>(null)
  const travelled = useRef(0)
  const path = useMemo(() => buildVacuumLoop(layout), [layout])
  const start = path[0] ?? ([-2, layout.minZ + 1.8] as Point)
  const body = useMemo(
    () =>
      buildKit((k) => {
        k.cyl(0.33, 0.35, 0.09, [0, 0.07, 0], "#23262e", { f: "gloss" })
        k.cyl(0.31, 0.33, 0.03, [0, 0.13, 0], "#d5dade", { f: "gloss" })
        k.cyl(0.24, 0.24, 0.012, [0, 0.148, 0], "#31353f", { f: "gloss" })
        k.ring(0.24, 0.01, [0, 0.153, 0], "#5fd4ea", { f: "glow", rot: [Math.PI / 2, 0, 0] })
        k.cyl(0.08, 0.08, 0.04, [0, 0.165, 0.09], "#15171c", { f: "gloss" })
      }),
    []
  )
  const spinner = useMemo(
    () =>
      buildKit((k) => {
        k.cyl(0.11, 0.11, 0.01, [0, 0.028, 0], "#3a404c", { f: "gloss" })
        k.box([0.2, 0.008, 0.03], [0, 0.03, 0], "#5fd4ea", { f: "glow" })
      }),
    []
  )

  useFrame((_, delta) => {
    if (!group.current) return
    const step = Math.min(delta, 0.05)
    if (!calm) travelled.current += step * SPEED
    const pose = samplePath(path, travelled.current)
    group.current.position.x = pose.x
    group.current.position.z = pose.z
    const now = group.current.rotation.y
    const near = now + Math.atan2(Math.sin(pose.yaw - now), Math.cos(pose.yaw - now))
    group.current.rotation.y = calm ? pose.yaw : MathUtils.damp(now, near, 8, step)
    if (brush.current && !calm) brush.current.rotation.y += step * 7
  })

  return (
    <group ref={group} position={[start[0], 0, start[1]]} scale={RADIUS / 0.35}>
      <KitMesh geometry={body} cast={false} />
      <group ref={brush}>
        <KitMesh geometry={spinner} cast={false} />
      </group>
    </group>
  )
}
