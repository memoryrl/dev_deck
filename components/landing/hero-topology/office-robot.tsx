"use client"

import { useMemo, useRef, type MutableRefObject } from "react"
import { useFrame } from "@react-three/fiber"
import { MathUtils, type Group } from "three"
import { KitMesh } from "@/components/landing/hero-topology/kit-mesh"
import { buildKit } from "@/components/landing/hero-topology/office-kit"
import type { DeskKind } from "@/lib/landing/topology-modules"

// 사무실 로봇 — 둥근 헬멧, 스모크 글라스 얼굴, 흰 관절. 루트가 발밑, 정면은 로컬 -Z다.
// 걷고 뛰고 손 흔드는 동작까지 관절 각도를 매 프레임 계산해서 쓰므로 별도 모델 파일이 없다.

export const ROBOT_COLORS: Record<DeskKind, { main: string; dark: string; eye: string }> = {
  prompt: { main: "#2673dd", dark: "#1a51a6", eye: "#7fe3ff" },
  career: { main: "#5fae88", dark: "#3d8465", eye: "#7dffd4" },
  games: { main: "#dc4c42", dark: "#a5322d", eye: "#ffa6dd" },
  community: { main: "#8558d6", dark: "#6039ab", eye: "#e6b8ff" },
  admin: { main: "#e39a3b", dark: "#b06f1f", eye: "#ffe08a" },
}

export const DESK_KINDS: DeskKind[] = ["prompt", "career", "games", "community", "admin"]

/** 예전 피부 번호(0, 1, 2…)를 홈 사무실 로봇 종류로 돌린다 */
export function kindForIndex(index: number): DeskKind {
  const n = DESK_KINDS.length
  return DESK_KINDS[((index % n) + n) % n]
}

/** sit: 앉아서 일하기, point: 앉아서 화면 가리키기, wave: 인사, guide: 앉아서 관객에게 설명하기, 나머지는 안내(escort)·시상·회의 동작 */
export type RobotPose = "sit" | "point" | "wave" | "guide" | "hop" | "walk" | "run" | "stand" | "search" | "idle" | "clap" | "nod" | "thumbs"

const HIP_Y = 0.46
const JOINT = "#eef0f4"
const SHELL = "#fafbfc"

function buildRobot(kind: DeskKind) {
  const { main, dark, eye } = ROBOT_COLORS[kind]
  const torso = buildKit((k) => {
    k.ball([0.17, 0.12, 0.15], [0, 0.02, 0], JOINT, { f: "gloss" })
    k.ball([0.235, 0.27, 0.2], [0, 0.26, 0], main, { f: "gloss" })
    k.ball([0.12, 0.13, 0.05], [0, 0.28, -0.17], SHELL, { f: "gloss" })
    k.cyl(0.07, 0.09, 0.1, [0, 0.52, 0], JOINT, { f: "gloss" })
    if (kind === "games") {
      // 양손에 쥔 게임패드
      k.box([0.34, 0.09, 0.15], [0, 0.23, -0.46], "#f3f3f5", { r: 0.045, f: "gloss", rot: [0.35, 0, 0] })
      for (const side of [-1, 1]) {
        k.ball([0.075, 0.06, 0.1], [side * 0.15, 0.2, -0.42], "#f3f3f5", { f: "gloss" })
        k.cyl(0.026, 0.026, 0.03, [side * 0.07, 0.285, -0.45], "#30343c", { rot: [0.35, 0, 0] })
      }
      k.ball([0.018, 0.014, 0.018], [0.14, 0.285, -0.47], "#e95540", { f: "glow" })
    }
  })
  const head = buildKit((k) => {
    k.ball([0.375, 0.35, 0.365], [0, 0.32, 0], main, { f: "gloss" })
    // 헬멧 이음선과 가느다란 하이라이트
    k.ring(0.367, 0.008, [0, 0.32, 0.03], dark, { f: "gloss", rot: [0, Math.PI / 2, 0], arc: Math.PI })
    k.ball([0.1, 0.028, 0.05], [-0.13, 0.615, -0.12], "#ffffff", { f: "gloss", rot: [0.4, 0.3, 0.32] })
    // 얼굴 유리
    k.ball([0.302, 0.222, 0.2], [0, 0.3, -0.215], dark, { f: "gloss" })
    k.ball([0.28, 0.2, 0.2], [0, 0.3, -0.232], "#0b0f1a", { f: "gloss" })
    k.ball([0.07, 0.014, 0.02], [0.13, 0.425, -0.372], "#8fa3c4", { f: "glow", rot: [0, -0.3, -0.35] })
    for (const side of [-1, 1]) {
      const big = kind === "games"
      k.cyl(0.125, 0.125, 0.09, [side * 0.375, 0.3, 0.01], big ? "#262a33" : dark, { f: "gloss", rot: [0, 0, Math.PI / 2] })
      k.cyl(0.095, 0.095, 0.035, [side * 0.43, 0.3, 0.01], big ? "#3b404c" : JOINT, { f: "gloss", rot: [0, 0, Math.PI / 2] })
      k.cyl(0.06, 0.06, 0.02, [side * 0.452, 0.3, 0.01], big ? "#e95540" : main, { f: "gloss", rot: [0, 0, Math.PI / 2] })
    }
    if (kind === "games") k.ring(0.4, 0.032, [0, 0.31, 0.01], "#262a33", { f: "gloss", arc: Math.PI })
    if (kind === "community") k.ball([0.055, 0.05, 0.055], [0, 0.69, 0], dark, { f: "gloss" })
  })
  const eyes = buildKit((k) => {
    for (const side of [-1, 1]) k.ball([0.028, 0.05, 0.02], [side * 0.1, 0, 0], eye, { f: "glow" })
  })
  const upperArm = buildKit((k) => {
    k.ball([0.075, 0.075, 0.075], [0, 0, 0], main, { f: "gloss" })
    k.capsule(0.052, 0.15, [0, -0.12, 0], JOINT, { f: "gloss" })
  })
  const foreArm = buildKit((k) => {
    k.ball([0.058, 0.058, 0.058], [0, 0, 0], dark, { f: "gloss" })
    k.capsule(0.062, 0.12, [0, -0.11, 0], main, { f: "gloss" })
    k.ball([0.068, 0.075, 0.06], [0, -0.235, 0], SHELL, { f: "gloss" })
  })
  const thigh = buildKit((k) => {
    k.capsule(0.07, 0.14, [0, -0.09, 0], JOINT, { f: "gloss" })
  })
  const shin = buildKit((k) => {
    k.capsule(0.07, 0.1, [0, -0.09, 0], main, { f: "gloss" })
    k.ball([0.09, 0.055, 0.14], [0, -0.215, -0.04], dark, { f: "gloss" })
  })
  return { torso, head, eyes, upperArm, foreArm, thigh, shin }
}

type Joint = [number, number]
/** [어깨 앞뒤, 어깨 벌림, 팔꿈치] × 왼팔·오른팔, [엉덩이, 무릎] × 왼다리·오른다리 */
type PoseTarget = {
  armL: [number, number, number]
  armR: [number, number, number]
  legL: Joint
  legR: Joint
  headYaw: number
  headPitch: number
  lean: number
}

const SIT: [Joint, Joint] = [[1.45, -1.35], [1.45, -1.35]]
const STAND: [Joint, Joint] = [[0, 0], [0, 0]]

function poseTarget(
  pose: RobotPose,
  kind: DeskKind,
  t: number,
  typing: number,
  restHead: number,
  standing: boolean,
  phase: number
): PoseTarget {
  if (pose === "walk" || pose === "run") {
    const speed = pose === "run" ? 13 : 9.5
    const swing = Math.sin(t * speed)
    const reach = pose === "run" ? 0.95 : 0.7
    return {
      armL: [-swing * reach, 0.12, 0.6],
      armR: [swing * reach, 0.12, 0.6],
      legL: [swing * reach, -Math.max(0, -Math.cos(t * speed)) * 0.9],
      legR: [-swing * reach, -Math.max(0, Math.cos(t * speed)) * 0.9],
      headYaw: 0,
      headPitch: 0,
      lean: pose === "run" ? 0.16 : 0.07,
    }
  }
  if (pose === "hop") {
    return { armL: [0.4, 1.3, 0.3], armR: [0.4, 1.3, 0.3], legL: [0.8, -1.1], legR: [0.8, -1.1], headYaw: 0, headPitch: 0, lean: 0 }
  }
  if (pose === "search") {
    return {
      armL: [1.1 + Math.sin(t * 11) * 0.35, 0.2, 0.5],
      armR: [1.1 - Math.sin(t * 11) * 0.35, 0.2, 0.5],
      legL: [0, 0],
      legR: [0, 0],
      headYaw: Math.sin(t * 4) * 0.35,
      headPitch: 0.2,
      lean: 0.18,
    }
  }
  const upright = standing || pose === "stand" || pose === "idle" || pose === "clap" || pose === "nod" || pose === "thumbs"
  const [legL, legR] = upright ? STAND : SIT
  const headRest = upright ? 0 : restHead
  if (pose === "wave") {
    return { armL: [0.75, 0.05, 0.9], armR: [0.1, 2.35 + Math.sin(t * 10) * 0.28, 0.25], legL, legR, headYaw: headRest, headPitch: 0, lean: 0 }
  }
  if (pose === "guide") {
    // 한 손을 펴서 권하고, 이따금 고개를 끄덕인다
    const beat = Math.sin(t * 2.2)
    return {
      armL: [0.7, 0.05, 0.95],
      armR: [0.55 + beat * 0.08, 0.7 + beat * 0.12, 0.85],
      legL,
      legR,
      headYaw: 0,
      headPitch: -0.16 + Math.max(0, Math.sin(t * 1.1)) ** 6 * 0.14,
      lean: 0.03,
    }
  }
  if (pose === "point") {
    return { armL: [0.55, 0, 1.05], armR: [1.75, -0.35, 0.05], legL, legR, headYaw: headRest, headPitch: 0, lean: 0.02 }
  }
  if (pose === "clap") {
    const beat = Math.sin(t * 13 + phase)
    const close = (beat + 1) * 0.5
    return {
      armL: [1.05, 0.18 + close * 0.42, 1.28 + close * 0.12],
      armR: [1.05, 0.18 + close * 0.42, 1.28 + close * 0.12],
      legL,
      legR,
      headYaw: 0,
      headPitch: 0.04,
      lean: 0.04,
    }
  }
  if (pose === "nod") {
    return {
      armL: [0.12, 0.16, 0.28],
      armR: [0.12, 0.16, 0.28],
      legL,
      legR,
      headYaw: 0,
      headPitch: 0.08 + Math.max(0, Math.sin(t * 5.2)) ** 2 * 0.28,
      lean: 0.02,
    }
  }
  if (pose === "thumbs") {
    return {
      armL: [0.1, 0.14, 0.22],
      armR: [0.15, 1.55, 0.08],
      legL,
      legR,
      headYaw: 0,
      headPitch: -0.06,
      lean: 0,
    }
  }
  if (pose === "stand" || pose === "idle") {
    const sway = Math.sin(t * 0.9 + phase) * 0.04
    return { armL: [sway, 0.12, 0.2], armR: [-sway, 0.12, 0.2], legL, legR, headYaw: 0, headPitch: 0, lean: 0 }
  }
  // sit
  if (kind === "games") {
    return { armL: [0.72, -0.18, 0.95], armR: [0.72, -0.18, 0.95], legL, legR, headYaw: restHead, headPitch: 0.04, lean: 0.03 }
  }
  const tap = typing * Math.sin(t * 16) * 0.11
  return { armL: [0.85 + tap, 0.02, 0.62], armR: [0.85 - tap, 0.02, 0.62], legL, legR, headYaw: restHead, headPitch: 0.03, lean: 0.05 }
}

/** 고개만 관객 쪽으로 튼 기본 각도 — 몸은 책상을 보고 얼굴 유리가 화면에서 읽히게 한다 */
const REST_HEAD = -1.3
const FOCUS_TURN = MathUtils.degToRad(6)

export function OfficeRobot({
  kind,
  pose,
  focused = false,
  phase = 0,
  calm = false,
  standing = false,
  lookYaw,
  lookPitch,
}: {
  kind: DeskKind
  pose: RobotPose
  /** 호버·키보드 포커스 — 고개를 6° 더 돌리고 손을 뗀다 */
  focused?: boolean
  /** 0부터 시작하는 순번 — 깜빡임·타이핑 차례를 엇갈리게 한다 */
  phase?: number
  /** 모션 감소 설정이면 대기 동작을 멈춘다 */
  calm?: boolean
  /** 서서 인사·대기할 때 앉은 다리 대신 선 다리를 쓴다 */
  standing?: boolean
  /** 선택됐을 때 카메라를 보기 위한 고개 각도(로컬) */
  lookYaw?: MutableRefObject<number | null>
  /** 로그인 화면처럼 포인터를 따라 고개를 숙이거나 들 때 */
  lookPitch?: MutableRefObject<number | null>
}) {
  const parts = useMemo(() => buildRobot(kind), [kind])
  const body = useRef<Group>(null)
  const head = useRef<Group>(null)
  const eyes = useRef<Group>(null)
  const armL = useRef<Group>(null)
  const armR = useRef<Group>(null)
  const elbowL = useRef<Group>(null)
  const elbowR = useRef<Group>(null)
  const legL = useRef<Group>(null)
  const legR = useRef<Group>(null)
  const kneeL = useRef<Group>(null)
  const kneeR = useRef<Group>(null)
  const settled = useRef(false)

  useFrame(({ clock }, rawDelta) => {
    const t = clock.elapsedTime
    const delta = Math.min(rawDelta, 0.05)
    // 순번을 엇갈려 타이핑하고, 몇 초마다 한 번씩 눈을 깜빡인다
    const cycle = (t + phase * 1.6) % 6.4
    const typing = !calm && cycle < 2.1 ? Math.sin((cycle / 2.1) * Math.PI) : 0
    const blink = !calm && (t * 0.65 + phase * 0.9) % 3.6 > 3.48 ? 0.12 : 1

    const target = poseTarget(pose, kind, calm ? 0 : t, focused ? 0 : typing, REST_HEAD, standing, phase)
    if (pose === "sit" && focused) {
      target.headYaw -= FOCUS_TURN
      if (kind === "prompt") {
        target.armL = [1.0, 0.35, 1.15]
        target.armR = [1.0, 0.35, 1.15]
      }
    }
    const canLook =
      pose === "point" ||
      pose === "wave" ||
      pose === "idle" ||
      pose === "stand" ||
      pose === "clap" ||
      pose === "nod" ||
      pose === "thumbs"
    if (canLook && lookYaw?.current != null) {
      target.headYaw = lookYaw.current
      // 위에서 내려다보는 관객과 눈을 맞추도록 살짝 올려다본다
      target.headPitch = lookPitch?.current ?? -0.16
    } else if (canLook && lookPitch?.current != null) {
      target.headPitch = lookPitch.current
    }
    // 앉아 일할 때도 숨 쉬듯 고개를 천천히 돌린다
    if (!calm && (pose === "sit" || pose === "point" || pose === "idle") && lookYaw?.current == null) {
      target.headYaw += Math.sin(t * 0.42 + phase * 1.15) * 0.16
      target.headPitch += Math.sin(t * 0.58 + phase) * 0.06
    }

    const snap = !settled.current
    settled.current = true
    const cyclic = pose === "walk" || pose === "run"
    const to = (current: number, next: number) =>
      snap ? next : MathUtils.damp(current, next, cyclic ? 26 : 12, delta)

    if (body.current) {
      body.current.rotation.x = to(body.current.rotation.x, -target.lean)
      body.current.position.y = HIP_Y + (!calm && pose !== "walk" && pose !== "run" ? Math.sin(t * 1.35 + phase) * 0.03 : 0)
    }
    if (head.current) {
      head.current.rotation.y = to(head.current.rotation.y, target.headYaw)
      head.current.rotation.x = to(head.current.rotation.x, -target.headPitch)
    }
    if (eyes.current) eyes.current.scale.y = blink
    const arm = (shoulder: Group | null, elbow: Group | null, [x, z, bend]: [number, number, number], side: 1 | -1) => {
      if (!shoulder || !elbow) return
      shoulder.rotation.x = to(shoulder.rotation.x, x)
      shoulder.rotation.z = to(shoulder.rotation.z, side * z)
      elbow.rotation.x = to(elbow.rotation.x, bend)
    }
    arm(armL.current, elbowL.current, target.armL, -1)
    arm(armR.current, elbowR.current, target.armR, 1)
    const leg = (hip: Group | null, knee: Group | null, [x, bend]: Joint) => {
      if (!hip || !knee) return
      hip.rotation.x = to(hip.rotation.x, x)
      knee.rotation.x = to(knee.rotation.x, bend)
    }
    leg(legL.current, kneeL.current, target.legL)
    leg(legR.current, kneeR.current, target.legR)
  })

  return (
    <group>
      <group ref={body} position={[0, HIP_Y, 0]}>
        <KitMesh geometry={parts.torso} />
        <group ref={head} position={[0, 0.55, 0]}>
          <KitMesh geometry={parts.head} />
          <group ref={eyes} position={[0, 0.3, -0.425]}>
            <KitMesh geometry={parts.eyes} />
          </group>
        </group>
        <group ref={armL} position={[-0.25, 0.4, 0]}>
          <KitMesh geometry={parts.upperArm} />
          <group ref={elbowL} position={[0, -0.24, 0]}>
            <KitMesh geometry={parts.foreArm} />
          </group>
        </group>
        <group ref={armR} position={[0.25, 0.4, 0]}>
          <KitMesh geometry={parts.upperArm} />
          <group ref={elbowR} position={[0, -0.24, 0]}>
            <KitMesh geometry={parts.foreArm} />
          </group>
        </group>
      </group>
      <group ref={legL} position={[-0.105, HIP_Y, 0]}>
        <KitMesh geometry={parts.thigh} />
        <group ref={kneeL} position={[0, -0.2, 0]}>
          <KitMesh geometry={parts.shin} />
        </group>
      </group>
      <group ref={legR} position={[0.105, HIP_Y, 0]}>
        <KitMesh geometry={parts.thigh} />
        <group ref={kneeR} position={[0, -0.2, 0]}>
          <KitMesh geometry={parts.shin} />
        </group>
      </group>
    </group>
  )
}
