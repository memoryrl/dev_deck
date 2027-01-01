"use client"

import { useEffect, useMemo, useRef, useState, type MutableRefObject } from "react"
import { useFrame, type ThreeEvent } from "@react-three/fiber"
import { CanvasTexture, MathUtils, SRGBColorSpace, type Group, type MeshBasicMaterial, type Sprite } from "three"
import { KitMesh } from "@/components/landing/hero-topology/kit-mesh"
import { buildKit, type Kit } from "@/components/landing/hero-topology/office-kit"
import { DESK_D, DESK_H, DESK_W, SEATED_Y, type Seat } from "@/components/landing/hero-topology/office-layout"
import { OfficeRobot } from "@/components/landing/hero-topology/office-robot"
import { ivy, lamp, plant, pot } from "@/components/landing/hero-topology/office-room"
import { RobotSpeech } from "@/components/landing/hero-topology/topology-robot"
import type { DeskKind, TopologyModuleNode } from "@/lib/landing/topology-modules"

// 메뉴 책상 — 가구는 고정, 로봇 관절과 모니터 화면만 움직인다.

const OAK = "#e0b17c"
const OAK_LIGHT = "#eac394"
const CREAM = "#e9ddcf"
const INK = "#23262e"
const DRAG_PX = 6

function monitorSize(kind: DeskKind): [number, number] {
  return kind === "career" ? [1.5, 0.78] : [1.12, 0.72]
}

/** 책상 위 기준 모니터 중심 */
function monitorPosition(kind: DeskKind): [number, number, number] {
  return [kind === "prompt" ? 0.22 : 0.36, DESK_H + 0.17 + monitorSize(kind)[1] / 2, -0.24]
}

function swivelChair(k: Kit) {
  // 등받이가 로컬 +Z. 로봇은 -Z를 본다
  k.ball([0.33, 0.09, 0.32], [0, 0.5, 0], CREAM)
  k.box([0.62, 0.5, 0.1], [0, 0.8, 0.32], CREAM, { r: 0.049, rot: [0.16, 0, 0] })
  k.ball([0.34, 0.2, 0.16], [0, 0.6, 0.22], CREAM)
  k.cyl(0.035, 0.035, 0.3, [0, 0.3, 0], INK, { f: "gloss" })
  k.cyl(0.055, 0.07, 0.08, [0, 0.15, 0], INK, { f: "gloss" })
  for (let i = 0; i < 5; i++) {
    k.at([0, 0, 0], (i / 5) * Math.PI * 2, () => {
      k.box([0.05, 0.045, 0.34], [0, 0.12, 0.17], INK, { r: 0.018, rot: [0.12, 0, 0], f: "gloss" })
      k.ball([0.04, 0.05, 0.05], [0, 0.05, 0.33], "#15171c", { f: "gloss" })
    })
  }
}

function keyboard(k: Kit, x: number, z: number) {
  k.box([0.46, 0.028, 0.17], [x, 0.016, z], "#dfe2e8", { r: 0.012 })
  for (let row = 0; row < 3; row++)
    for (let col = 0; col < 10; col++) k.box([0.034, 0.014, 0.036], [x - 0.193 + col * 0.043, 0.036, z - 0.046 + row * 0.046], INK, { r: 0.005 })
}

function pencilCup(k: Kit, x: number, z: number, color: string) {
  k.cyl(0.07, 0.065, 0.16, [x, 0.08, z], color)
  ;["#e0a84e", "#3e5c7c", "#7a4a2c"].forEach((tone, i) =>
    k.cyl(0.009, 0.009, 0.22, [x - 0.025 + i * 0.026, 0.2, z + (i % 2) * 0.02], tone, { rot: [0.1 * (i - 1), 0, 0.14 * (1 - i)] })
  )
}

function deskProps(k: Kit, kind: DeskKind) {
  if (kind === "prompt") {
    k.at([-0.66, 0, -0.3], 0, () => lamp(k), 1.25)
    k.box([0.28, 0.12, 0.26], [0.88, 0.06, -0.2], "#b9a48f", { r: 0.02 })
    k.box([0.24, 0.06, 0.22], [0.88, 0.15, -0.2], "#3a57c9", { r: 0.02 })
    k.box([0.17, 0.17, 0.17], [0.88, 0.27, -0.2], "#86a8ff", { r: 0.02, f: "glow" })
    k.box([0.1, 0.1, 0.1], [0.92, 0.29, -0.16], "#e4edff", { r: 0.02, f: "glow" })
    k.box([0.36, 0.035, 0.26], [0.78, 0.018, 0.26], "#2b4a80", { r: 0.012, rot: [0, 0.12, 0] })
    k.box([0.34, 0.012, 0.24], [0.78, 0.04, 0.26], "#3c62a5", { r: 0.005, rot: [0, 0.12, 0] })
    keyboard(k, 0.05, 0.12)
    k.ball([0.05, 0.028, 0.07], [0.42, 0.02, 0.2], "#f7f7f9", { f: "gloss" })
  } else if (kind === "career") {
    ;["#e9dcc4", "#d3a86b", "#e9dcc4", "#b98750", "#e3d2b4"].forEach((tone, i) => {
      k.box([0.085, 0.42, 0.3], [-0.98 + i * 0.09, 0.21, -0.26], tone, { r: 0.01 })
      k.box([0.045, 0.12, 0.01], [-0.98 + i * 0.09, 0.28, -0.107], "#ffffff", { r: 0.004 })
    })
    // 건축 모형
    k.box([0.44, 0.04, 0.34], [-0.83, 0.02, 0.27], "#4a5148", { r: 0.012 })
    k.box([0.2, 0.2, 0.18], [-0.88, 0.14, 0.25], "#f4f2ee", { r: 0.008 })
    k.box([0.26, 0.1, 0.22], [-0.8, 0.09, 0.28], "#e6e3dd", { r: 0.008 })
    k.box([0.14, 0.08, 0.14], [-0.72, 0.18, 0.24], "#f4f2ee", { r: 0.008 })
    for (let i = 0; i < 6; i++) k.box([0.022, 0.03, 0.006], [-0.9 + (i % 3) * 0.05, 0.13 + Math.floor(i / 3) * 0.06, 0.343], "#6d7780", { r: 0.002 })
    for (const [x, z] of [[-1.01, 0.4], [-0.65, 0.4], [-0.64, 0.14]]) k.ball([0.035, 0.045, 0.035], [x, 0.07, z], "#5c8f4a")
    keyboard(k, 0.05, 0.14)
    pencilCup(k, 0.72, 0.1, "#cdbda6")
    k.box([0.3, 0.03, 0.2], [0.72, 0.015, 0.32], "#c48d57", { r: 0.01 })
    k.box([0.2, 0.03, 0.14], [0.74, 0.045, 0.32], "#6f8f86", { r: 0.01 })
  } else if (kind === "games") {
    k.cyl(0.09, 0.08, 0.17, [-0.88, 0.085, 0.2], "#f1e8dc", { f: "gloss" })
    k.cyl(0.076, 0.076, 0.006, [-0.88, 0.171, 0.2], "#6a452d")
    k.ring(0.05, 0.015, [-0.775, 0.085, 0.2], "#f1e8dc", { f: "gloss" })
    k.box([0.36, 0.045, 0.25], [0.78, 0.023, 0.26], "#5b6d78", { r: 0.012, rot: [0, -0.1, 0] })
    k.box([0.34, 0.045, 0.24], [0.79, 0.068, 0.26], "#d9663f", { r: 0.012, rot: [0, 0.05, 0] })
  } else {
    // 방송용 마이크
    k.cyl(0.11, 0.12, 0.03, [-0.9, 0.015, 0.04], INK, { f: "gloss" })
    k.cyl(0.016, 0.016, 0.2, [-0.9, 0.12, 0.04], INK, { f: "gloss" })
    k.capsule(0.085, 0.16, [-0.9, 0.37, 0.04], "#3a3d46", { f: "gloss" })
    k.cyl(0.09, 0.09, 0.05, [-0.9, 0.34, 0.04], "#a8adb8", { f: "gloss" })
    k.ring(0.13, 0.012, [-0.9, 0.34, 0.04], INK, { f: "gloss", rot: [0, 0, Math.PI], arc: Math.PI })
    k.at([-0.6, 0, -0.3], 0, () => lamp(k), 1.25)
    k.box([0.1, 0.016, 0.18], [-0.72, 0.009, 0.3], "#7c62c4", { r: 0.007, rot: [0, 0.3, 0] })
    keyboard(k, 0.05, 0.14)
    pencilCup(k, 0.92, -0.16, "#a9a9b2")
    k.at([0.9, 0, 0.24], 0, () => {
      pot(k, 0.12, 0.15)
      plant(k, 61, { height: 0.24, count: 9, width: 0.12 })
      ivy(k, 63, 0.5, 0.2, 34)
    })
    k.at([0.98, -0.1, 0.46], 0, () => ivy(k, 67, 0.3, 0.42, 34))
  }
}

function buildDesk(kind: DeskKind) {
  const [mw, mh] = monitorSize(kind)
  const [mx, my, mz] = monitorPosition(kind)
  return buildKit((k) => {
    k.box([DESK_W, 0.075, DESK_D], [0, DESK_H - 0.037, 0], OAK_LIGHT, { r: 0.025 })
    k.box([DESK_W - 0.2, 0.09, DESK_D - 0.16], [0, DESK_H - 0.11, 0], OAK)
    for (const x of [-1, 1])
      for (const z of [-1, 1]) k.box([0.11, DESK_H - 0.07, 0.11], [x * (DESK_W / 2 - 0.09), (DESK_H - 0.07) / 2, z * (DESK_D / 2 - 0.09)], OAK)
    k.box([mw + 0.06, mh + 0.06, 0.05], [mx, my, mz], INK, { r: 0.022, f: "gloss" })
    k.box([0.09, 0.26, 0.04], [mx, DESK_H + 0.13, mz - 0.04], INK, { f: "gloss" })
    k.box([0.42, 0.022, 0.24], [mx, DESK_H + 0.011, mz], INK, { r: 0.01, f: "gloss" })
    k.at([0, DESK_H, 0], 0, () => deskProps(k, kind))
  })
}

const ease = (p: number) => p * p * (3 - 2 * p)

/** 모니터 화면. p는 포커스 연출 진행도(0→1), 1이 평소 화면이다. time이 있으면 대기 중에도 화면이 살짝 움직인다 */
function drawScreen(ctx: CanvasRenderingContext2D, kind: DeskKind, p: number, time = 0) {
  const { width: w, height: h } = ctx.canvas
  const box = (x: number, y: number, bw: number, bh: number, r: number, fill: string) => {
    ctx.fillStyle = fill
    ctx.beginPath()
    ctx.roundRect(x, y, bw, bh, r)
    ctx.fill()
  }
  ctx.globalAlpha = 1
  if (kind === "prompt") {
    const bg = ctx.createLinearGradient(0, 0, w, h)
    bg.addColorStop(0, "#0f1f4d")
    bg.addColorStop(1, "#0a1435")
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, w, h)
    const gap = 62 + Math.sin(p * Math.PI) * 20
    const bob = Math.sin(time * 0.85) * 7
    ;["#2c7df0", "#4f9bff", "#8cc6ff"].forEach((tone, i) => {
      const y = h * 0.5 + (1 - i) * gap + bob * (i - 1)
      ctx.globalAlpha = 0.88
      ctx.fillStyle = tone
      ctx.beginPath()
      ctx.moveTo(w * 0.5, y - 58)
      ctx.lineTo(w * 0.74, y)
      ctx.lineTo(w * 0.5, y + 58)
      ctx.lineTo(w * 0.26, y)
      ctx.closePath()
      ctx.fill()
      ctx.globalAlpha = 1
      ctx.strokeStyle = "#cbe6ff"
      ctx.lineWidth = 3
      ctx.stroke()
    })
  } else if (kind === "career") {
    ctx.fillStyle = "#13242f"
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = "#1c3341"
    ctx.fillRect(0, 0, w, 34)
    ctx.fillRect(0, 34, 104, h)
    for (let i = 0; i < 7; i++) {
      box(18, 62 + i * 42, 62, 8, 4, "#4b6a7a")
      ctx.fillStyle = "rgba(130,170,180,.14)"
      ctx.fillRect(104, 84 + i * 42, w, 2)
    }
    const idle = p >= 1 ? 0.28 + 0.22 * (0.5 + 0.5 * Math.sin(time * 0.32)) : 0
    const reach = 104 + (w - 104) * (0.06 + 0.6 * ease(p) + idle)
    ;[
      [140, 56, 180],
      [196, 98, 220],
      [280, 140, 190],
      [330, 182, 250],
      [410, 224, 170],
      [470, 266, 130],
    ].forEach(([x, y, length]) => {
      box(x, y, length, 20, 6, "#2d5f58")
      const done = Math.min(length, reach - x)
      if (done > 8) box(x, y, done, 20, 6, "#6ee0a8")
    })
    ctx.fillStyle = "#e8fff5"
    ctx.fillRect(reach, 40, 3, h - 56)
  } else if (kind === "games") {
    const sky = ctx.createLinearGradient(0, 0, 0, h)
    sky.addColorStop(0, "#4b3fa8")
    sky.addColorStop(0.45, "#b06ac4")
    sky.addColorStop(0.72, "#ffab91")
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, w, h)
    const shift = Math.sin(p * Math.PI) * 22 + Math.sin(time * 0.38) * 12
    const poly = (fill: string, points: number[][], dx: number) => {
      ctx.fillStyle = fill
      ctx.beginPath()
      points.forEach(([x, y], i) => (i ? ctx.lineTo(x * w + dx, y * h) : ctx.moveTo(x * w + dx, y * h)))
      ctx.fill()
    }
    ctx.fillStyle = "rgba(255,226,235,.75)"
    for (const [x, y, r] of [[0.14, 0.24, 22], [0.19, 0.22, 28], [0.25, 0.25, 20], [0.82, 0.33, 22], [0.87, 0.31, 26]]) {
      ctx.beginPath()
      ctx.arc(x * w - shift * 0.4, y * h, r, 0, 7)
      ctx.fill()
    }
    poly("#6a5fb8", [[-0.1, 1], [0.12, 0.52], [0.3, 0.72], [0.55, 0.2], [0.8, 0.64], [0.92, 0.5], [1.1, 0.78], [1.1, 1]], -shift * 0.5)
    poly("#f3e9ff", [[0.55, 0.2], [0.47, 0.37], [0.52, 0.42], [0.55, 0.36], [0.6, 0.44], [0.65, 0.375]], -shift * 0.5)
    poly("#4a4199", [[-0.1, 1], [-0.1, 0.72], [0.2, 0.66], [0.45, 0.8], [0.75, 0.7], [1.1, 0.8], [1.1, 1]], -shift * 0.8)
    for (let i = 0; i < 26; i++) {
      const x = i / 25
      const tall = 0.14 + ((i * 37) % 11) / 90 + (Math.abs(x - 0.5) > 0.3 ? 0.08 : 0)
      poly("#241f5c", [[x - 0.03, 1], [x, 1 - tall], [x + 0.03, 1]], -shift * 1.4)
    }
  } else {
    const bg = ctx.createLinearGradient(0, 0, w, h)
    bg.addColorStop(0, "#5a45d6")
    bg.addColorStop(1, "#4733b8")
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, w, h)
    const bubble = (x: number, y: number, bw: number, bh: number, tone: string, tail: 1 | -1, start: number) => {
      const q = ease(Math.min(1, Math.max(0, (p - start) / 0.45)))
      ctx.globalAlpha = q * (p >= 1 ? 0.82 + 0.18 * (0.5 + 0.5 * Math.sin(time * 1.1 + start * 4)) : 1)
      const dy = (1 - q) * 60
      box(x, y + dy, bw, bh, 34, tone)
      const tx = tail < 0 ? x + 50 : x + bw - 50
      ctx.beginPath()
      ctx.moveTo(tx - 20, y + bh + dy - 4)
      ctx.lineTo(tx + 20, y + bh + dy - 4)
      ctx.lineTo(tx + tail * 24, y + bh + dy + 34)
      ctx.fill()
      box(x + 38, y + dy + bh * 0.3, bw - 76, 13, 6, "#7a63e6")
      box(x + 38, y + dy + bh * 0.56, (bw - 76) * 0.66, 13, 6, "#7a63e6")
      ctx.globalAlpha = 1
    }
    bubble(w * 0.16, h * 0.18, w * 0.4, h * 0.3, "#d9ccff", -1, 0.4)
    bubble(w * 0.44, h * 0.5, w * 0.4, h * 0.3, "#f0eaff", 1, 0)
  }
}

const FOCUS_SECONDS = 0.7

function Screen({ kind, focused, calm }: { kind: DeskKind; focused: boolean; calm: boolean }) {
  const [mw, mh] = monitorSize(kind)
  const [mx, my, mz] = monitorPosition(kind)
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas")
    canvas.width = 640
    canvas.height = Math.round((640 * mh) / mw)
    const next = new CanvasTexture(canvas)
    next.colorSpace = SRGBColorSpace
    next.anisotropy = 4
    const ctx = canvas.getContext("2d")
    if (ctx) drawScreen(ctx, kind, 1)
    return next
  }, [kind, mw, mh])
  useEffect(() => () => texture.dispose(), [texture])

  const material = useRef<MeshBasicMaterial>(null)
  const progress = useRef(1)
  const idleWait = useRef(0)
  useEffect(() => {
    if (focused && !calm) progress.current = 0
  }, [focused, calm])

  useFrame(({ clock }, delta) => {
    if (material.current) {
      const goal = focused ? 1.12 : 0.94
      material.current.color.setScalar(material.current.color.r + (goal - material.current.color.r) * Math.min(1, delta * 14))
    }
    const focusing = progress.current < 1
    if (focusing) progress.current = Math.min(1, progress.current + delta / FOCUS_SECONDS)
    else if (calm) return
    else {
      idleWait.current += delta
      if (idleWait.current < 0.09) return
      idleWait.current = 0
    }
    const ctx = (texture.image as HTMLCanvasElement).getContext("2d")
    if (ctx) drawScreen(ctx, kind, progress.current, calm ? 0 : clock.elapsedTime)
    texture.needsUpdate = true
  })

  return (
    <mesh position={[mx, my, mz + 0.0265]}>
      <planeGeometry args={[mw, mh]} />
      <meshBasicMaterial ref={material} map={texture} />
    </mesh>
  )
}

function Steam({ calm }: { calm: boolean }) {
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas")
    canvas.width = 64
    canvas.height = 128
    const ctx = canvas.getContext("2d")
    if (ctx) {
      ctx.filter = "blur(2px)"
      ctx.lineWidth = 6
      ctx.lineCap = "round"
      const fade = ctx.createLinearGradient(0, 0, 0, 128)
      fade.addColorStop(0, "rgba(255,255,255,0)")
      fade.addColorStop(0.6, "rgba(255,255,255,.75)")
      fade.addColorStop(1, "rgba(255,255,255,.1)")
      ctx.strokeStyle = fade
      for (const x of [22, 42]) {
        ctx.beginPath()
        ctx.moveTo(x, 120)
        ctx.bezierCurveTo(x - 18, 84, x + 18, 56, x - 4, 12)
        ctx.stroke()
      }
    }
    return new CanvasTexture(canvas)
  }, [])
  useEffect(() => () => texture.dispose(), [texture])
  const material = useRef<{ opacity: number }>(null)
  const sprite = useRef<Sprite>(null)
  useFrame(({ clock }) => {
    if (calm) return
    const t = clock.elapsedTime
    if (material.current) material.current.opacity = 0.5 + Math.sin(t * 1.3) * 0.15
    if (sprite.current) {
      sprite.current.position.y = DESK_H + 0.37 + Math.sin(t * 0.9) * 0.025
      sprite.current.position.x = -0.88 + Math.sin(t * 0.6) * 0.015
    }
  })
  return (
    <sprite ref={sprite} position={[-0.88, DESK_H + 0.37, 0.2]} scale={[0.2, 0.38, 1]}>
      <spriteMaterial ref={material as never} map={texture} transparent depthWrite={false} opacity={0.5} />
    </sprite>
  )
}

export function OfficeDesk({
  module,
  seat,
  index,
  focused,
  active,
  greeting,
  chairYaws,
  robotHidden,
  calm,
  onHover,
  onSelect,
}: {
  module: TopologyModuleNode
  seat: Seat
  index: number
  focused: boolean
  active: boolean
  greeting?: { title: string; detail: string }
  chairYaws: MutableRefObject<Map<string, number>>
  robotHidden: boolean
  calm: boolean
  onHover: (id: string | null) => void
  onSelect: () => void
}) {
  const { kind } = module
  const desk = useMemo(() => (seat.lead ? null : buildDesk(kind)), [kind, seat.lead])
  const chair = useMemo(() => (seat.lead ? null : buildKit(swivelChair)), [seat.lead])
  const chairRef = useRef<Group>(null)
  const ahead = useRef<number | null>(0)
  // 고르면 의자째 돌아앉아 손을 흔들고, 이어서 안내하는 손짓을 한다
  const [waving, setWaving] = useState(false)
  useEffect(() => {
    if (!active || calm) return
    setWaving(true)
    const timer = window.setTimeout(() => setWaving(false), 2600)
    return () => {
      window.clearTimeout(timer)
      setWaving(false)
    }
  }, [active, calm])

  // 고른 동안에는 카메라를 따라 바라본다(방을 돌려도 눈을 맞춘다)
  useFrame(({ camera }, delta) => {
    const chairGroup = chairRef.current
    if (!chairGroup) return
    const goal = active
      ? Math.atan2(chairGroup.position.x - camera.position.x, chairGroup.position.z - camera.position.z)
      : seat.yaw
    const now = chairGroup.rotation.y
    const near = now + Math.atan2(Math.sin(goal - now), Math.cos(goal - now))
    chairGroup.rotation.y = calm ? near : MathUtils.damp(now, near, 6, Math.min(delta, 0.05))
    chairYaws.current.set(module.id, chairGroup.rotation.y)
  })

  const [dx, , dz] = seat.desk
  const [cx, , cz] = seat.chair
  return (
    <>
      <group position={seat.desk}>
        {desk ? <KitMesh geometry={desk} /> : null}
        {seat.lead ? null : <Screen kind={kind} focused={focused || active} calm={calm} />}
        {kind === "games" && !seat.lead ? <Steam calm={calm} /> : null}
      </group>
      <group ref={chairRef} position={seat.chair}>
        {chair ? <KitMesh geometry={chair} /> : null}
        {module.vacant || robotHidden ? null : (
          <group position={[0, SEATED_Y, 0]}>
            <OfficeRobot
              kind={kind}
              pose={active ? (waving ? "wave" : "guide") : kind === "career" && focused ? "point" : "sit"}
              lookYaw={active ? ahead : undefined}
              focused={focused || active}
              phase={index}
              calm={calm}
            />
            {active && greeting ? <RobotSpeech {...greeting} above /> : null}
          </group>
        )}
      </group>
      {module.vacant ? null : (
        <mesh
          position={[(dx + cx) / 2 + 0.1, 0.95, (dz + cz) / 2]}
          onPointerOver={(event: ThreeEvent<PointerEvent>) => {
            event.stopPropagation()
            if (event.pointerType === "mouse") onHover(module.id)
          }}
          onPointerOut={() => onHover(null)}
          onClick={(event: ThreeEvent<MouseEvent>) => {
            event.stopPropagation()
            // 돌리다가 책상 위에서 손을 뗀 것은 선택이 아니다
            if (event.delta <= DRAG_PX) onSelect()
          }}
        >
          <boxGeometry args={[2.3, 1.9, 1.7]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
        </mesh>
      )}
    </>
  )
}
