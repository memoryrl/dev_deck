"use client"

import { useEffect, useMemo, useRef } from "react"
import { useFrame } from "@react-three/fiber"
import { AdditiveBlending, CanvasTexture, SRGBColorSpace, type Group, type MeshBasicMaterial, type Points, type Sprite } from "three"
import { KitMesh } from "@/components/landing/hero-topology/kit-mesh"
import { buildKit, seededRandom, type Kit } from "@/components/landing/hero-topology/office-kit"
import { HALF_W, WALL_H, WALL_T, type OfficeLayout } from "@/components/landing/hero-topology/office-layout"
import { DOOR_HEIGHT, DOOR_WIDTH } from "@/components/landing/hero-topology/topology-door"

// 벽·창·책장·뒷책상·커피 코너. 화분·창밖·먼지·빛무리는 대기 중에 살짝 움직인다.

const OAK = "#d9a873"
const OAK_LIGHT = "#e6bd8a"
const OAK_DARK = "#b98450"
const WALNUT = "#8a5a3a"
const WALNUT_DARK = "#6b432b"
const WALL = "#f4ebe4"
const WALL_TRIM = "#fbf6f2"
const FRAME = "#a08a6d"
const CREAM = "#eee4d8"
const INK = "#23262e"
const FELT = "#8fae97"
const FELT_EDGE = "#a5c0aa"
const NAVY = "#17244f"
const LEAVES = ["#3c7d2f", "#4f9438", "#2c6428", "#69a843"]

const WINDOWS: [number, number][] = [
  [2.35, 3.85],
  [4.0, 5.6],
]
const SILL = 0.72
const HEAD = 2.42

export function plant(k: Kit, seed: number, { height = 0.85, count = 13, width = 0.26 } = {}) {
  const random = seededRandom(seed)
  for (let i = 0; i < count; i++) {
    const inner = i / count
    const yaw = i * 2.4 + random() * 0.5
    const tilt = 0.35 + inner * 0.95
    const length = height * (0.72 + random() * 0.4)
    const stem = height * (0.1 + inner * 0.38)
    k.leaf(length, width * (0.85 + random() * 0.4), [Math.sin(yaw) * 0.04, stem, Math.cos(yaw) * 0.04], yaw, tilt, 0.32 + random() * 0.25, LEAVES[i % 4])
    k.cyl(0.012, 0.016, stem + 0.05, [Math.sin(yaw) * 0.02, stem / 2, Math.cos(yaw) * 0.02], "#4b7a34")
  }
}

export function pot(k: Kit, radius: number, height: number, color = CREAM) {
  k.cyl(radius, radius * 0.86, height, [0, height / 2, 0], color)
  k.ring(radius - 0.012, 0.022, [0, height, 0], color, { rot: [Math.PI / 2, 0, 0] })
  k.cyl(radius * 0.88, radius * 0.88, 0.02, [0, height - 0.01, 0], "#4a3527")
}

export function ivy(k: Kit, seed: number, spread: number, drop: number, count: number) {
  const random = seededRandom(seed)
  for (let i = 0; i < count; i++) {
    const fall = random() ** 1.4
    const x = (random() - 0.5) * spread * (1 - fall * 0.55)
    const z = (random() - 0.4) * spread * 0.7
    k.leaf(0.15 + random() * 0.07, 0.15 + random() * 0.06, [x, 0.16 - fall * drop + random() * 0.14, z + 0.06], random() * 6.3, 0.3 - fall, 0.4, LEAVES[i % 4])
  }
}

function books(k: Kit, seed: number, width: number, height: number, depth: number, palette: string[]) {
  const random = seededRandom(seed)
  let z = -width / 2
  while (z < width / 2 - 0.05) {
    const thick = 0.055 + random() * 0.035
    const tall = height * (0.68 + random() * 0.24)
    k.box([depth * (0.8 + random() * 0.15), tall, thick - 0.006], [0, tall / 2, z + thick / 2], palette[Math.floor(random() * palette.length)], { r: 0.008 })
    z += thick
  }
}

function bookshelf(k: Kit) {
  const W = 1.9
  const D = 0.52
  const H = 2.5
  k.box([0.04, H, W], [-D / 2 + 0.02, H / 2, 0], WALNUT_DARK)
  for (const side of [-1, 1]) k.box([D, H, 0.07], [0, H / 2, (side * (W - 0.07)) / 2], WALNUT, { r: 0.03 })
  k.box([D + 0.02, 0.08, W + 0.02], [0, H, 0], WALNUT, { r: 0.035 })
  k.box([D, 0.42, W], [0, 0.25, 0], WALNUT)
  k.box([0.02, 0.32, W / 2 - 0.1], [D / 2 + 0.005, 0.26, W / 4 - 0.02], "#94633f")
  k.box([0.02, 0.32, W / 2 - 0.1], [D / 2 + 0.005, 0.26, -W / 4 + 0.02], "#94633f")
  const tiers = [0.5, 1.16, 1.8]
  for (const y of [...tiers, 1.8]) k.box([D, 0.05, W - 0.1], [0, y - 0.03, 0], WALNUT)
  for (const y of [1.1, 1.74, 2.43]) k.box([0.05, 0.02, W - 0.2], [-D / 2 + 0.09, y, 0], "#ffcf7d", { f: "glow" })
  const cool = ["#2f4a6d", "#40618a", "#5a7ca0", "#c9b490", "#7a5236", "#2c5a57"]
  const warm = ["#e8d6b4", "#d8b987", "#c69a62", "#efe2c8"]
  k.at([0.04, 1.8, -0.22], 0, () => books(k, 5, 1.2, 0.56, 0.32, cool))
  k.at([0.04, 1.8, 0.66], 0, () => books(k, 8, 0.36, 0.5, 0.32, warm))
  k.at([0.04, 1.16, 0.55], 0, () => books(k, 11, 0.6, 0.52, 0.32, [...warm, "#4d6d73"]))
  k.box([0.2, 0.34, 0.22], [0.04, 1.33, 0.08], "#f3e4c5", { r: 0.03 })
  k.at([0.04, 1.16, -0.5], 0, () => books(k, 14, 0.62, 0.5, 0.32, ["#8a5a3a", "#b08256", "#33383f", "#6d7f86"]))
  k.at([0.04, 0.5, 0.36], 0, () => books(k, 19, 0.98, 0.55, 0.32, cool))
  k.ball([0.19, 0.19, 0.19], [0.06, 0.69, -0.55], "#ffe6ae", { f: "glow" })
}

function deskFrame(k: Kit, width: number, depth: number, height: number) {
  k.box([width, 0.075, depth], [0, height - 0.037, 0], OAK_LIGHT, { r: 0.025 })
  k.box([width - 0.2, 0.09, depth - 0.16], [0, height - 0.11, 0], OAK)
  for (const x of [-1, 1])
    for (const z of [-1, 1]) k.box([0.1, height - 0.07, 0.1], [x * (width / 2 - 0.09), (height - 0.07) / 2, z * (depth / 2 - 0.09)], OAK)
}

export function lamp(k: Kit, shade = INK) {
  k.cyl(0.11, 0.12, 0.025, [0, 0.013, 0], shade, { f: "gloss" })
  k.cyl(0.013, 0.013, 0.46, [0, 0.24, 0], shade, { f: "gloss" })
  k.cyl(0.05, 0.17, 0.13, [0.06, 0.5, 0.03], shade, { f: "gloss", rot: [0.12, 0, -0.18] })
  k.cyl(0.125, 0.125, 0.012, [0.07, 0.435, 0.037], "#ffdf9e", { f: "glow", rot: [0.12, 0, -0.18] })
}

function mug(k: Kit, x: number, y: number, z: number, color = "#f7f1e8", size = 1) {
  k.cyl(0.062 * size, 0.056 * size, 0.13 * size, [x, y + 0.065 * size, z], color, { f: "gloss" })
  k.cyl(0.052 * size, 0.052 * size, 0.004, [x, y + 0.131 * size, z], "#6a452d")
  k.ring(0.036 * size, 0.011 * size, [x + 0.075 * size, y + 0.066 * size, z], color, { f: "gloss" })
}

function jar(k: Kit, x: number, y: number, z: number) {
  k.cyl(0.075, 0.075, 0.17, [x, y + 0.085, z], "#7a4a2c", { f: "gloss" })
  k.cyl(0.078, 0.078, 0.05, [x, y + 0.19, z], "#efe6d8", { f: "gloss" })
  k.cyl(0.07, 0.07, 0.035, [x, y + 0.23, z], OAK_DARK)
}

function purifier(k: Kit) {
  k.cyl(0.25, 0.25, 0.06, [0, 0.03, 0], INK, { f: "gloss" })
  k.cyl(0.24, 0.24, 0.98, [0, 0.55, 0], "#faf8f5", { f: "gloss" })
  k.cyl(0.25, 0.25, 0.13, [0, 1.1, 0], INK, { f: "gloss" })
  k.ring(0.125, 0.012, [0, 1.17, 0], "#5fd4ea", { f: "glow", rot: [Math.PI / 2, 0, 0] })
}

/** 뒷책상 앞 빈 의자 */
function sideChair(k: Kit) {
  k.ball([0.3, 0.07, 0.29], [0, 0.6, 0], CREAM)
  k.ball([0.29, 0.29, 0.07], [0, 0.86, 0.27], CREAM, { rot: [0.16, 0, 0] })
  for (const x of [-1, 1])
    for (const z of [-1, 1])
      k.cyl(0.02, 0.014, 0.6, [x * 0.21, 0.29, z * 0.2], INK, { rot: [z * -0.12, 0, x * 0.12] })
}

function pantry(k: Kit) {
  const W = 1.85
  const D = 0.62
  const H = 0.98
  k.box([W, H - 0.06, D], [0, (H - 0.06) / 2, 0], OAK)
  for (let i = 0; i < 26; i++) {
    if (i === 13) continue
    k.box([0.042, H - 0.2, 0.03], [-W / 2 + 0.06 + i * 0.0692, (H - 0.1) / 2, D / 2 + 0.012], i % 2 ? OAK_LIGHT : "#dcae7a", { r: 0.01 })
  }
  k.box([W + 0.08, 0.07, D + 0.08], [0, H, 0], WALL_TRIM, { r: 0.025, f: "gloss" })
  const top = H + 0.035
  // 커피머신 — 눈 두 개가 달린 이 방의 다섯 번째 얼굴
  k.box([0.4, 0.52, 0.38], [-0.52, top + 0.27, -0.04], INK, { r: 0.05, f: "gloss" })
  k.box([0.42, 0.07, 0.46], [-0.52, top + 0.035, 0.04], "#15171c", { r: 0.02 })
  k.cyl(0.1, 0.12, 0.1, [-0.52, top + 0.57, -0.06], "#15171c", { f: "gloss" })
  k.box([0.14, 0.08, 0.12], [-0.52, top + 0.3, 0.2], "#3b404a", { r: 0.02, f: "gloss" })
  for (const side of [-1, 1]) {
    k.ball([0.04, 0.04, 0.02], [-0.52 + side * 0.095, top + 0.43, 0.155], "#f4f1ea", { f: "gloss" })
    k.ball([0.018, 0.018, 0.012], [-0.52 + side * 0.095, top + 0.43, 0.175], "#15171c", { f: "gloss" })
  }
  k.box([0.5, 0.025, 0.3], [0.1, top + 0.014, 0.1], OAK_DARK)
  mug(k, -0.02, top + 0.025, 0.1, "#f3eadf", 1.45)
  k.box([0.5, 0.025, 0.24], [0.62, top + 0.014, 0.1], OAK_DARK)
  jar(k, 0.5, top + 0.025, 0.1)
  jar(k, 0.72, top + 0.025, 0.1)
}

function waterCooler(k: Kit) {
  k.box([0.48, 1.38, 0.46], [0, 0.69, 0], "#fbfaf8", { r: 0.05, f: "gloss" })
  k.box([0.3, 0.42, 0.02], [0, 1.04, 0.232], "#7fb6e8", { r: 0.02, f: "glow" })
  k.box([0.3, 0.3, 0.02], [0, 0.62, 0.228], "#dfe4ea", { r: 0.02 })
  k.box([0.05, 0.07, 0.06], [-0.06, 0.71, 0.25], "#2673dd", { r: 0.012, f: "gloss" })
  k.box([0.05, 0.07, 0.06], [0.06, 0.71, 0.25], "#e95540", { r: 0.012, f: "gloss" })
  k.box([0.3, 0.03, 0.1], [0, 0.48, 0.26], "#c9ced6", { r: 0.01 })
}

function framedArt(k: Kit, w: number, h: number, shapes: (k: Kit) => void) {
  k.box([w, h, 0.05], [0, 0, 0.025], OAK, { r: 0.012 })
  k.box([w - 0.09, h - 0.09, 0.02], [0, 0, 0.05], "#f8f5ef", { r: 0.004 })
  shapes(k)
}

function buildRoom(layout: OfficeLayout) {
  const { minZ, maxZ, doorZ } = layout
  const wallX = -HALF_W + WALL_T / 2
  const wallZ = minZ + WALL_T / 2

  const leftWall = buildKit((k) => {
    const panel = (z0: number, z1: number, y0: number, y1: number) => {
      if (z1 - z0 < 0.01 || y1 - y0 < 0.01) return
      k.box([WALL_T, y1 - y0, z1 - z0], [wallX, (y0 + y1) / 2, (z0 + z1) / 2], WALL, { r: 0.004 })
    }
    const holes = [
      ...WINDOWS.map(([a, b]) => [minZ + a, minZ + b, SILL, HEAD]),
      [doorZ - DOOR_WIDTH / 2 - 0.08, doorZ + DOOR_WIDTH / 2 + 0.08, 0, DOOR_HEIGHT + 0.08],
    ]
    let cursor = minZ
    for (const [z0, z1, y0, y1] of holes) {
      panel(cursor, z0, 0, WALL_H)
      panel(z0, z1, 0, y0)
      panel(z0, z1, y1, WALL_H)
      cursor = z1
    }
    panel(cursor, maxZ, 0, WALL_H)
    k.box([WALL_T + 0.05, 0.07, maxZ - minZ + 0.04], [wallX, WALL_H + 0.02, 0], WALL_TRIM, { r: 0.03 })
    k.box([WALL_T + 0.04, WALL_H, 0.07], [wallX, WALL_H / 2, maxZ], WALL_TRIM, { r: 0.03 })
    for (const [a, b] of WINDOWS) {
      const z0 = minZ + a
      const z1 = minZ + b
      const mid = (z0 + z1) / 2
      const bar = (h: number, d: number, y: number, z: number, t = 0.06) => k.box([0.1, h, d], [wallX + 0.03, y, z], FRAME, { r: t * 0.2 })
      for (const z of [z0 + 0.035, z1 - 0.035]) bar(HEAD - SILL, 0.07, (HEAD + SILL) / 2, z)
      for (const y of [SILL + 0.035, HEAD - 0.035]) bar(0.07, z1 - z0, y, mid)
      bar(HEAD - SILL, 0.055, (HEAD + SILL) / 2, mid)
      for (const i of [1, 2, 3]) bar(0.03, z1 - z0, SILL + ((HEAD - SILL) * i) / 4, mid)
      k.box([0.26, 0.05, z1 - z0 + 0.1], [wallX + 0.08, SILL - 0.02, mid], WALL_TRIM, { r: 0.015 })
    }
  })

  const backWall = buildKit((k) => {
    k.box([HALF_W * 2, WALL_H, WALL_T], [0, WALL_H / 2, wallZ], WALL, { r: 0.004 })
    k.box([HALF_W * 2 + 0.04, 0.07, WALL_T + 0.05], [0, WALL_H + 0.02, wallZ], WALL_TRIM, { r: 0.03 })
    k.box([0.07, WALL_H, WALL_T + 0.04], [HALF_W, WALL_H / 2, wallZ], WALL_TRIM, { r: 0.03 })
    k.box([HALF_W * 2 - 0.2, 0.12, 0.04], [0, 0.06, minZ + WALL_T + 0.01], WALL_TRIM, { r: 0.01 })
    const face = minZ + WALL_T
    k.at([-2.3, 1.72, face], 0, () =>
      framedArt(k, 0.82, 1.12, () => {
        k.box([0.34, 0.4, 0.012], [-0.14, 0.2, 0.062], "#4b79a8", { r: 0.005 })
        k.cyl(0.2, 0.2, 0.012, [0.12, 0.1, 0.068], "#e8d9bd", { rot: [Math.PI / 2, 0, 0] })
        k.cyl(0.19, 0.19, 0.012, [0.08, -0.24, 0.07], "#7f9a80", { rot: [Math.PI / 2, 0, 0] })
      })
    )
    k.box([2.2, 1.14, 0.1], [0.02, 1.98, face + 0.05], NAVY, { r: 0.045 })
    k.box([2.08, 1.02, 0.02], [0.02, 1.98, face + 0.102], "#1b2a5c", { r: 0.008 })
    k.at([1.72, 1.7, face], 0, () =>
      framedArt(k, 0.62, 0.96, () => {
        k.cyl(0.15, 0.15, 0.012, [0.02, 0.2, 0.062], "#a9bf9f", { rot: [Math.PI / 2, 0, 0] })
        k.cyl(0.15, 0.15, 0.012, [-0.03, -0.12, 0.066], "#54796a", { rot: [Math.PI / 2, 0, 0] })
        k.box([0.36, 0.1, 0.012], [0, -0.3, 0.064], "#e4d3b4", { r: 0.004 })
      })
    )
    // 커피 코너 위 선반
    k.at([3.05, 1.78, face], 0, () => {
      k.box([1.75, 0.06, 0.3], [0, 0, 0.15], OAK, { r: 0.015 })
      k.box([1.5, 0.018, 0.03], [0, -0.04, 0.05], "#ffd48a", { f: "glow" })
      jar(k, -0.66, 0.03, 0.15)
      mug(k, -0.32, 0.03, 0.15, "#f7f1e8", 1.3)
      mug(k, -0.04, 0.03, 0.15, "#f7f1e8", 1.3)
    })
  })

  const furniture = buildKit((k) => {
    k.at([-HALF_W + WALL_T + 0.28, 0, minZ + 1.14], 0, () => bookshelf(k))

    k.at([-3.3, 0, minZ + 0.55], 0, () => purifier(k))
    k.at([-HALF_W + 1.42, 0, maxZ - 0.5], 0, () => purifier(k))

    // 뒷책상(관리자 자리) — 손님에게는 메뉴가 아니라 배경이다
    k.at([0, 0, minZ + 0.82], 0, () => {
      deskFrame(k, 2.7, 0.78, 0.82)
      k.box([0.24, 0.04, 0.16], [-0.72, 0.84, 0.12], "#f4ede0")
      k.at([-0.42, 0.82, -0.12], 0, () => lamp(k))
      k.at([0.28, 0.82, 0.02], -0.12, () => {
        k.box([0.56, 0.022, 0.38], [0, 0.012, 0.06], "#c9ced6", { f: "gloss" })
        k.box([0.5, 0.004, 0.2], [0, 0.025, 0.02], "#4a4f5a")
        k.box([0.56, 0.38, 0.02], [0, 0.2, -0.17], INK, { f: "gloss", rot: [-0.22, 0, 0] })
        k.box([0.52, 0.34, 0.004], [0, 0.202, -0.157], "#38445c", { f: "gloss", rot: [-0.22, 0, 0] })
      })
      k.box([0.24, 0.05, 0.18], [0.76, 0.845, 0.1], "#efe6d6")
      const spines = ["#7c9a86", "#a9bba6", "#c98b52", "#b5623f"]
      spines.forEach((color, i) => k.box([0.085, 0.4 - (i % 2) * 0.03, 0.3], [0.98 + i * 0.092, 1.02 - (i % 2) * 0.015, -0.02], color, { r: 0.01 }))
    })
    k.at([-0.25, 0, minZ + 1.72], -0.5, () => sideChair(k))

    k.at([2.92, 0, minZ + WALL_T + 0.35], 0, () => pantry(k))
    k.at([4.25, 0, minZ + WALL_T + 0.32], 0, () => waterCooler(k))
    k.at([5.36, 0, minZ + 0.72], 0, () => {
      for (const x of [-1, 1])
        for (const z of [-1, 1]) k.cyl(0.028, 0.02, 0.62, [x * 0.24, 0.31, z * 0.24], OAK, { rot: [z * -0.06, 0, x * 0.06] })
      k.box([0.56, 0.035, 0.05], [0, 0.22, 0], OAK)
      k.box([0.05, 0.035, 0.56], [0, 0.22, 0], OAK)
    })
  })

  // 파티션 — 등판 하나와 책상 사이 날개. 첫 책상 뒤는 창을 보게 비워 둔다
  const partitions = buildKit((k) => {
    for (let row = 0; row < layout.rows; row++) {
      const z = layout.rowZ(row) - 0.66
      const panels: [number, number][] = [
        [-2.62, 0.3],
        [0.34, 3.14],
        [3.18, 5.86],
      ]
      for (const [a, b] of panels) {
        k.box([b - a, 1.3, 0.11], [(a + b) / 2, 0.68, z], FELT, { r: 0.045 })
        k.box([b - a - 0.1, 0.02, 0.05], [(a + b) / 2, 1.325, z], FELT_EDGE, { r: 0.009 })
      }
      for (const x of [-2.6, 0.32, 3.16]) {
        k.box([0.11, 1.12, 1.2], [x, 0.59, z + 0.62], FELT, { r: 0.045 })
        k.box([0.05, 0.02, 1.06], [x, 1.145, z + 0.62], FELT_EDGE, { r: 0.009 })
      }
    }
  })

  return { leftWall, backWall, furniture, partitions }
}

function canvasTexture(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext("2d")
  if (ctx) draw(ctx)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

function drawOutside(ctx: CanvasRenderingContext2D, dark: boolean) {
  const { width: w, height: h } = ctx.canvas
  const random = seededRandom(dark ? 91 : 71)
  const sky = ctx.createLinearGradient(0, 0, 0, h)
  if (dark) {
    sky.addColorStop(0, "#0c1d47")
    sky.addColorStop(0.65, "#1a3566")
    sky.addColorStop(1, "#22406a")
  } else {
    sky.addColorStop(0, "#fffbe6")
    sky.addColorStop(1, "#f1f3cd")
  }
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, w, h)
  if (dark) {
    for (let i = 0; i < 70; i++) {
      ctx.fillStyle = `hsla(${random() > 0.4 ? 32 : 205}, 90%, 70%, ${0.12 + random() * 0.3})`
      ctx.beginPath()
      ctx.arc(random() * w, h * (0.6 + random() * 0.4), 4 + random() * 9, 0, 7)
      ctx.fill()
    }
    const moon = ctx.createRadialGradient(w * 0.635, h * 0.125, 4, w * 0.635, h * 0.125, 60)
    moon.addColorStop(0, "rgba(190,220,255,.6)")
    moon.addColorStop(1, "rgba(120,170,255,0)")
    ctx.fillStyle = moon
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = "#e4f0ff"
    ctx.beginPath()
    ctx.arc(w * 0.635, h * 0.125, 19, 0, 7)
    ctx.fill()
  }
  for (let i = 0; i < 620; i++) {
    const x = random() * w
    const y = random() * h
    if (dark && Math.hypot(x - w * 0.635, y - h * 0.125) < 60) continue
    const size = 8 + random() * 24
    ctx.fillStyle = dark
      ? `hsla(${175 + random() * 40}, 45%, ${12 + random() * 14}%, ${0.25 + random() * 0.3})`
      : `hsla(${64 + random() * 38}, ${48 + random() * 25}%, ${44 + random() * 36}%, ${0.22 + random() * 0.4})`
    ctx.beginPath()
    ctx.ellipse(x, y, size, size * 0.5, random() * 3, 0, 7)
    ctx.fill()
  }
}

/** 창으로 들어온 빛이 앞쪽 빈 타일에 떨어진 자리. 창살과 나뭇잎 그림자까지 한 장에 구워 둔다 */
function drawLightPatches(ctx: CanvasRenderingContext2D, layout: OfficeLayout) {
  const { width: w, height: h } = ctx.canvas
  const toPx = (x: number, z: number): [number, number] => [((x + HALF_W) / (HALF_W * 2)) * w, ((z + layout.halfD) / (layout.halfD * 2)) * h]
  const SLANT_X = 2.35
  const SLANT_Z = 0.72
  ctx.filter = "blur(5px)"
  ctx.fillStyle = "#fff"
  for (const [a, b] of WINDOWS) {
    for (let col = 0; col < 2; col++) {
      for (let row = 0; row < 4; row++) {
        const z0 = layout.minZ + a + ((b - a) * (col + 0.06)) / 2
        const z1 = layout.minZ + a + ((b - a) * (col + 0.94)) / 2
        const y0 = SILL + ((HEAD - SILL) * (row + 0.06)) / 4
        const y1 = SILL + ((HEAD - SILL) * (row + 0.94)) / 4
        ctx.globalAlpha = 0.95 - row * 0.16
        ctx.beginPath()
        ;[[z0, y0], [z1, y0], [z1, y1], [z0, y1]].forEach(([z, y], i) => {
          const [px, py] = toPx(-HALF_W + y * SLANT_X, z + y * SLANT_Z)
          if (i) ctx.lineTo(px, py)
          else ctx.moveTo(px, py)
        })
        ctx.fill()
      }
    }
  }
  const random = seededRandom(17)
  ctx.globalCompositeOperation = "destination-out"
  ctx.filter = "blur(4px)"
  for (let i = 0; i < 150; i++) {
    const [px, py] = toPx(-HALF_W + 1 + random() * 5.5, layout.minZ + 2.4 + random() * 5.4)
    ctx.globalAlpha = 0.25 + random() * 0.55
    ctx.beginPath()
    ctx.ellipse(px, py, 8 + random() * 22, 4 + random() * 8, random() * 3, 0, 7)
    ctx.fill()
  }
}

function SwayingFoliage({
  position,
  yaw = 0,
  phase,
  calm,
  token,
  build,
}: {
  position: [number, number, number]
  yaw?: number
  phase: number
  calm: boolean
  token: string
  build: (k: Kit) => void
}) {
  const group = useRef<Group>(null)
  // token이 바뀔 때만 다시 굽는다. build는 매 렌더 새 함수라 의존성에 넣지 않는다
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const geometry = useMemo(() => buildKit(build), [token])
  useFrame(({ clock }) => {
    if (!group.current || calm) return
    const t = clock.elapsedTime
    group.current.rotation.z = Math.sin(t * 0.72 + phase) * 0.055
    group.current.rotation.x = Math.sin(t * 0.54 + phase * 1.4) * 0.038
  })
  return (
    <group position={position} rotation={[0, yaw, 0]}>
      <group ref={group}>
        <KitMesh geometry={geometry} />
      </group>
    </group>
  )
}

function WindowLife({ layout, dark, calm }: { layout: OfficeLayout; dark: boolean; calm: boolean }) {
  const clouds = useRef<Group>(null)
  const windowsFrom = layout.minZ + WINDOWS[0][0]
  const windowsTo = layout.minZ + WINDOWS[1][1]
  const midZ = (windowsFrom + windowsTo) / 2
  useFrame(({ clock }) => {
    if (!clouds.current || calm) return
    const t = clock.elapsedTime
    clouds.current.children.forEach((child, index) => {
      child.position.z = midZ + (index - 1) * 0.85 + Math.sin(t * 0.07 + index * 1.3) * 0.42
      child.position.y = 1.35 + (index % 2) * 0.38 + Math.sin(t * 0.11 + index) * 0.07
    })
  })
  const tone = dark ? "#9eb6e8" : "#fff8e4"
  return (
    <group ref={clouds} position={[-HALF_W - 0.18, 0, 0]}>
      {[0, 1, 2].map((index) => (
        <mesh key={index} position={[0, 1.4, midZ + (index - 1) * 0.85]} scale={[0.08, 0.16, 0.38 + index * 0.06]}>
          <sphereGeometry args={[1, 10, 8]} />
          <meshBasicMaterial color={tone} transparent opacity={dark ? 0.18 : 0.34} depthWrite={false} />
        </mesh>
      ))}
    </group>
  )
}

function DustMotes({ layout, calm }: { layout: OfficeLayout; calm: boolean }) {
  const points = useRef<Points>(null)
  const count = 26
  const base = useMemo(() => {
    const values = new Float32Array(count * 3)
    const random = seededRandom(44)
    for (let i = 0; i < count; i++) {
      values[i * 3] = -HALF_W + 0.7 + random() * 3.4
      values[i * 3 + 1] = 0.45 + random() * 1.7
      values[i * 3 + 2] = layout.minZ + 2.1 + random() * 5.2
    }
    return values
  }, [layout])
  useFrame(({ clock }) => {
    if (!points.current || calm) return
    const t = clock.elapsedTime
    const attr = points.current.geometry.getAttribute("position")
    for (let i = 0; i < count; i++) {
      attr.setX(i, base[i * 3] + Math.sin(t * 0.2 + i * 0.7) * 0.16)
      attr.setY(i, base[i * 3 + 1] + Math.sin(t * 0.33 + i) * 0.12)
      attr.setZ(i, base[i * 3 + 2] + Math.cos(t * 0.16 + i * 0.5) * 0.14)
    }
    attr.needsUpdate = true
  })
  return (
    <points ref={points}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[base, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.038} color="#fff4d2" transparent opacity={0.42} depthWrite={false} sizeAttenuation />
    </points>
  )
}

function CoffeeSteam({ layout, calm }: { layout: OfficeLayout; calm: boolean }) {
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
      fade.addColorStop(0.55, "rgba(255,255,255,.7)")
      fade.addColorStop(1, "rgba(255,255,255,.08)")
      ctx.strokeStyle = fade
      ctx.beginPath()
      ctx.moveTo(32, 120)
      ctx.bezierCurveTo(14, 84, 50, 56, 28, 12)
      ctx.stroke()
    }
    return new CanvasTexture(canvas)
  }, [])
  useEffect(() => () => texture.dispose(), [texture])
  const material = useRef<{ opacity: number }>(null)
  const sprite = useRef<Sprite>(null)
  useFrame(({ clock }) => {
    if (calm) return
    const t = clock.elapsedTime
    if (material.current) material.current.opacity = 0.38 + Math.sin(t * 1.15) * 0.12
    if (sprite.current) sprite.current.position.y = 1.58 + Math.sin(t * 0.85) * 0.03
  })
  return (
    <sprite ref={sprite} position={[2.4, 1.58, layout.minZ + 0.52]} scale={[0.16, 0.32, 1]}>
      <spriteMaterial ref={material as never} map={texture} transparent depthWrite={false} opacity={0.38} />
    </sprite>
  )
}

export function OfficeRoom({ layout, dark, calm }: { layout: OfficeLayout; dark: boolean; calm: boolean }) {
  const room = useMemo(() => buildRoom(layout), [layout])
  const outside = useMemo(() => canvasTexture(768, 384, (ctx) => drawOutside(ctx, dark)), [dark])
  const patches = useMemo(() => canvasTexture(1024, Math.round((1024 * layout.halfD) / HALF_W), (ctx) => drawLightPatches(ctx, layout)), [layout])
  const sign = useMemo(
    () =>
      canvasTexture(512, 192, (ctx) => {
        ctx.fillStyle = "#fff"
        ctx.font = '700 118px "Pretendard Variable", -apple-system, "Segoe UI", sans-serif'
        ctx.textAlign = "center"
        ctx.textBaseline = "middle"
        ctx.fillText("DevDeck", 256, 100)
      }),
    []
  )
  useEffect(() => () => outside.dispose(), [outside])
  useEffect(() => () => patches.dispose(), [patches])
  useEffect(() => () => sign.dispose(), [sign])

  // 돌려 보다가 벽 뒤로 넘어가면 그 벽만 비워서 안이 계속 보이게 한다
  const leftWall = useRef<Group>(null)
  const backWall = useRef<Group>(null)
  const patchMat = useRef<MeshBasicMaterial>(null)
  useFrame(({ camera, clock }) => {
    if (leftWall.current) leftWall.current.visible = camera.position.x > -0.5
    if (backWall.current) backWall.current.visible = camera.position.z > -0.5
    if (patchMat.current && !calm) {
      const base = dark ? 0.42 : 0.24
      patchMat.current.opacity = base + Math.sin(clock.elapsedTime * 0.45) * 0.045
    }
  })

  const windowsFrom = layout.minZ + WINDOWS[0][0]
  const windowsTo = layout.minZ + WINDOWS[1][1]
  const shelfX = -HALF_W + WALL_T + 0.28
  const shelfZ = layout.minZ + 1.14
  const face = layout.minZ + WALL_T

  return (
    <>
      <group ref={leftWall}>
        <KitMesh geometry={room.leftWall} cast={false} />
        <mesh position={[-HALF_W + 0.03, (SILL + HEAD) / 2, (windowsFrom + windowsTo) / 2]} rotation={[0, Math.PI / 2, 0]}>
          <planeGeometry args={[windowsTo - windowsFrom, HEAD - SILL]} />
          <meshBasicMaterial map={outside} />
        </mesh>
        <WindowLife layout={layout} dark={dark} calm={calm} />
      </group>
      <group ref={backWall}>
        <KitMesh geometry={room.backWall} cast={false} />
        <mesh position={[0.02, 1.98, layout.minZ + WALL_T + 0.118]}>
          <planeGeometry args={[1.7, 0.64]} />
          <meshBasicMaterial map={sign} transparent />
        </mesh>
      </group>
      <KitMesh geometry={room.furniture} />
      <KitMesh geometry={room.partitions} />
      <SwayingFoliage
        position={[-HALF_W + 0.72, 0, layout.minZ + 2.45]}
        phase={0.4}
        calm={calm}
        token={`back-left-${layout.minZ}`}
        build={(k) => {
          pot(k, 0.2, 0.32)
          k.at([0, 0.3, 0], 0.4, () => plant(k, 7, { height: 0.52, count: 12, width: 0.2 }))
        }}
      />
      <SwayingFoliage
        position={[-1.05, 0.82, layout.minZ + 0.77]}
        phase={1.1}
        calm={calm}
        token={`lead-${layout.minZ}`}
        build={(k) => {
          pot(k, 0.13, 0.2)
          k.at([0, 0.18, 0], 0.9, () => plant(k, 13, { height: 0.4, count: 11, width: 0.17 }))
        }}
      />
      <SwayingFoliage
        position={[5.36, 0.24, layout.minZ + 0.72]}
        phase={2.2}
        calm={calm}
        token={`stand-${layout.minZ}`}
        build={(k) => {
          pot(k, 0.29, 0.44, "#f5efe7")
          k.at([0, 0.4, 0], 0.7, () => plant(k, 23, { height: 0.9, count: 12, width: 0.38 }))
        }}
      />
      <SwayingFoliage
        position={[-HALF_W + 0.74, 0, layout.maxZ - 0.62]}
        phase={0.8}
        calm={calm}
        token={`front-left-${layout.maxZ}`}
        build={(k) => {
          pot(k, 0.36, 0.72, "#e9dfd3")
          k.at([0, 0.68, 0], 1.7, () => plant(k, 41, { height: 0.8, count: 13, width: 0.4 }))
        }}
      />
      <SwayingFoliage
        position={[shelfX + 0.1, 2.54, shelfZ - 0.55]}
        phase={1.7}
        calm={calm}
        token={`shelf-pot-${layout.minZ}`}
        build={(k) => {
          pot(k, 0.15, 0.16)
          ivy(k, 31, 0.8, 0.5, 90)
        }}
      />
      <SwayingFoliage
        position={[shelfX + 0.24, 2.45, shelfZ - 0.78]}
        phase={2.6}
        calm={calm}
        token={`shelf-ivy-${layout.minZ}`}
        build={(k) => ivy(k, 37, 0.42, 1.25, 70)}
      />
      <SwayingFoliage
        position={[3.61, 1.81, face + 0.16]}
        phase={0.2}
        calm={calm}
        token={`pantry-pot-${layout.minZ}`}
        build={(k) => {
          pot(k, 0.11, 0.13)
          ivy(k, 53, 0.62, 0.4, 46)
        }}
      />
      <SwayingFoliage
        position={[3.73, 1.66, face + 0.28]}
        phase={1.9}
        calm={calm}
        token={`pantry-ivy-${layout.minZ}`}
        build={(k) => ivy(k, 57, 0.26, 0.62, 26)}
      />
      <CoffeeSteam layout={layout} calm={calm} />
      <DustMotes layout={layout} calm={calm} />
      <mesh position={[0, 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[HALF_W * 2, layout.halfD * 2]} />
        <meshBasicMaterial
          ref={patchMat}
          map={patches}
          transparent
          depthWrite={false}
          blending={AdditiveBlending}
          color={dark ? "#2f6cff" : "#ffdcae"}
          opacity={dark ? 0.42 : 0.24}
        />
      </mesh>
    </>
  )
}
