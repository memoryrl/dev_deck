"use client"

import { useEffect, useMemo, useRef, useState, type MutableRefObject } from "react"
import { useFrame, useThree } from "@react-three/fiber"
import { MathUtils, Vector3, type Group, type Material, type Mesh } from "three"
import { DESK_W, HALF_W, SEATED_Y, type OfficeLayout, type Seat } from "@/components/landing/hero-topology/office-layout"
import { OfficeRobot, type RobotPose } from "@/components/landing/hero-topology/office-robot"
import { RobotSpeech } from "@/components/landing/hero-topology/topology-robot"
import type { DeskKind } from "@/lib/landing/topology-modules"

export type EscortPath = {
  /** 의자 위 로봇 발 위치(월드) */
  start: Vector3
  /** 의자에서 뛰어내려 착지하는 바닥 지점 */
  landing: Vector3
  /** 착지 이후 순서대로 지나는 바닥 경로 — 마지막 두 점이 문 안쪽·문 밖 */
  waypoints: Vector3[]
}

/** 왼쪽 창가를 따라 문으로 가는 통로 */
const AISLE_X = -HALF_W + 0.62

/**
 * 좌석에서 출입문까지의 도보 경로. 의자 뒤로 뛰어내려 → 그 줄 앞 통로를 따라 왼쪽 통로까지 →
 * 문 앞 → 문 밖. 뒷책상(관리자)은 파티션 뒤 복도로 돌아 나온다.
 */
export function buildEscortPath(seat: Seat, layout: Pick<OfficeLayout, "minZ" | "doorZ">): EscortPath {
  const [x, , z] = seat.chair
  const start = new Vector3(x, SEATED_Y, z)
  const landing = new Vector3(x, 0, z + 0.72)
  const alongZ = seat.lead ? layout.minZ + 3.2 : Math.max(landing.z, layout.doorZ)
  const points: [number, number][] = [
    [x - (seat.lead ? 0.4 : DESK_W * 0.2), alongZ],
    [AISLE_X, alongZ],
    [AISLE_X, layout.doorZ],
    [-HALF_W - 0.9, layout.doorZ],
  ]
  const waypoints: Vector3[] = []
  for (const [px, pz] of points) {
    const point = new Vector3(px, 0, pz)
    if (!waypoints.at(-1)?.equals(point)) waypoints.push(point)
  }
  return { start, landing, waypoints }
}

type Phase = "greet" | "hop" | "walk" | "gone"

const GREET_DURATION = 1.05
const HOP_DURATION = 0.5
const HOP_ARC = 0.36
const TURN_SPEED = 9
const DOOR_TRIGGER_DISTANCE = 1.5
const EXIT_HOLD = 0.35
// 먼 자리에서도 3초 안팎에 문에 닿게 속도를 거리로 정한다. 빠르면 걷기 대신 뛰기 동작.
const WALK_TARGET_SECONDS = 2.8
const MIN_SPEED = 1.7
const MAX_SPEED = 3.1
const RUN_THRESHOLD = 2.4

function facingFor(dx: number, dz: number) {
  // 모델 시선이 로컬 -Z이므로 진행 방향 d를 보려면 yaw = atan2(-dx, -dz)
  return Math.atan2(-dx, -dz)
}

function turnToward(current: number, target: number, delta: number) {
  const shortest = Math.atan2(Math.sin(target - current), Math.cos(target - current))
  return MathUtils.damp(current, current + shortest, TURN_SPEED, delta)
}

/**
 * 메뉴/하위 메뉴를 고르면 그 책상의 로봇 대신 씬 최상위에 그려지는 "안내 로봇".
 * 의자에서 "따라오세요!" 인사 → 뛰어내림 → 경로를 따라 문까지 → 문 열고 나가며
 * 사라짐 → `onExit`. 위치는 `positionRef`로 매 프레임 공유해 카메라가 따라가게 한다.
 */
export function TopologyEscortRobot({
  path,
  kind,
  yaw: seatYaw,
  speechTitle,
  speechDetail,
  doorOpenRef,
  positionRef,
  onExit,
}: {
  path: EscortPath
  kind: DeskKind
  /** 의자에 앉아 있던 방향 */
  yaw: number
  speechTitle: string
  speechDetail: string
  doorOpenRef: MutableRefObject<number>
  positionRef: MutableRefObject<Vector3 | null>
  onExit: () => void
}) {
  const { camera } = useThree()
  const groupRef = useRef<Group>(null)
  const yawRef = useRef<Group>(null)

  const [phase, setPhase] = useState<Phase>("greet")
  const [speechVisible, setSpeechVisible] = useState(true)
  const phaseRef = useRef<Phase>("greet")
  const elapsed = useRef(0)
  const facing = useRef(0)
  const segment = useRef(0)
  const exitedAt = useRef<number | null>(null)
  const exitCalled = useRef(false)
  const fadeMaterials = useRef<Material[] | null>(null)
  const scratch = useRef(new Vector3())
  const lookYaw = useRef<number | null>(0)

  const totalLength = useMemo(() => {
    let length = 0
    let prev = path.landing
    for (const point of path.waypoints) {
      length += prev.distanceTo(point)
      prev = point
    }
    return length
  }, [path])
  const speed = MathUtils.clamp(totalLength / WALK_TARGET_SECONDS, MIN_SPEED, MAX_SPEED)
  const walkPose: RobotPose = speed > RUN_THRESHOLD ? "run" : "walk"
  const doorInside = path.waypoints[path.waypoints.length - 2] ?? path.landing
  const doorOutside = path.waypoints[path.waypoints.length - 1] ?? path.landing

  useEffect(() => {
    const group = groupRef.current
    if (!group) return
    group.position.copy(path.start)
    // 앉아 있던 방향 그대로 시작해 교체가 튀지 않게 한다
    facing.current = seatYaw
    if (yawRef.current) yawRef.current.rotation.y = facing.current
    positionRef.current = group.position
    return () => {
      positionRef.current = null
      doorOpenRef.current = 0
    }
  }, [path, seatYaw, positionRef, doorOpenRef])

  function goTo(next: Phase) {
    phaseRef.current = next
    elapsed.current = 0
    setPhase(next)
  }

  function collectFadeMaterials(group: Group) {
    const materials: Material[] = []
    group.traverse((child) => {
      const material = (child as Mesh).isMesh ? ((child as Mesh).material as Material) : null
      if (!material) return
      // 불투명으로 컴파일된 셰이더는 alpha를 1로 고정하므로 프로그램을 다시 만들게 한다
      material.transparent = true
      material.needsUpdate = true
      materials.push(material)
    })
    return materials
  }

  useFrame((_, rawDelta) => {
    const group = groupRef.current
    const yaw = yawRef.current
    if (!group || !yaw) return
    const delta = Math.min(rawDelta, 0.05)
    elapsed.current += delta
    const current = phaseRef.current

    if (current === "greet") {
      const dx = camera.position.x - group.position.x
      const dz = camera.position.z - group.position.z
      facing.current = turnToward(facing.current, facingFor(dx, dz), delta)
      if (elapsed.current >= GREET_DURATION) goTo("hop")
    } else if (current === "hop") {
      const t = MathUtils.clamp(elapsed.current / HOP_DURATION, 0, 1)
      const ease = t * t * (3 - 2 * t)
      group.position.lerpVectors(path.start, path.landing, ease)
      group.position.y += Math.sin(t * Math.PI) * HOP_ARC
      facing.current = turnToward(
        facing.current,
        facingFor(path.landing.x - path.start.x, path.landing.z - path.start.z),
        delta
      )
      if (t >= 1) {
        group.position.copy(path.landing)
        segment.current = 0
        goTo("walk")
      }
    } else if (current === "walk") {
      let remaining = speed * delta
      while (remaining > 0 && segment.current < path.waypoints.length) {
        const target = path.waypoints[segment.current]
        const toTarget = scratch.current.subVectors(target, group.position)
        toTarget.y = 0
        const distance = toTarget.length()
        if (distance <= remaining) {
          group.position.copy(target)
          remaining -= distance
          segment.current += 1
        } else {
          toTarget.multiplyScalar(remaining / distance)
          group.position.add(toTarget)
          facing.current = turnToward(facing.current, facingFor(toTarget.x, toTarget.z), delta)
          remaining = 0
        }
      }

      const toDoor = group.position.distanceTo(doorInside)
      if (toDoor < DOOR_TRIGGER_DISTANCE) doorOpenRef.current = 1

      // 문 안쪽 → 문 밖 구간에서 서서히 사라진다
      const exitLength = doorInside.distanceTo(doorOutside)
      if (segment.current >= path.waypoints.length - 1 && exitLength > 0) {
        if (!fadeMaterials.current) {
          fadeMaterials.current = collectFadeMaterials(group)
          setSpeechVisible(false)
        }
        const progress = MathUtils.clamp(1 - group.position.distanceTo(doorOutside) / exitLength, 0, 1)
        for (const material of fadeMaterials.current) material.opacity = 1 - progress
      }

      if (segment.current >= path.waypoints.length) {
        doorOpenRef.current = 0
        exitedAt.current = elapsed.current
        goTo("gone")
      }
    } else if (current === "gone") {
      if (!exitCalled.current && exitedAt.current != null && elapsed.current >= EXIT_HOLD) {
        exitCalled.current = true
        onExit()
      }
    }

    yaw.rotation.y = facing.current
  })

  const pose: RobotPose = phase === "greet" ? "wave" : phase === "hop" ? "hop" : walkPose

  return (
    <group ref={groupRef} position={path.start}>
      <group ref={yawRef}>
        <OfficeRobot kind={kind} pose={pose} lookYaw={lookYaw} />
      </group>
      {phase !== "gone" && speechVisible ? <RobotSpeech title={speechTitle} detail={speechDetail} above /> : null}
    </group>
  )
}
