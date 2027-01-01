"use client"

import { useEffect, useMemo } from "react"
import { useThree } from "@react-three/fiber"
import {
  CanvasTexture,
  Color,
  ExtrudeGeometry,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  Shape,
  SRGBColorSpace,
} from "three"
import { seededRandom } from "@/components/landing/hero-topology/office-kit"
import { floorOutline, type OfficeLayout } from "@/components/landing/hero-topology/office-layout"

// 사무실 육각(벌집) 타일 바닥.
// 지오메트리로 육각을 수백 개 세우는 대신 캔버스로 한 번 그린 텍스처를 반복해서 입힌다.
// 텍스처 한 장 안에 육각 64개(8열 × 4쌍)를 서로 다른 명도로 그려 두어서, 반복되어도
// 같은 타일이 줄지어 보이지 않는다.
const COLS = 8
const PAIRS = 4
const HEX_PX = 80 // 육각 하나의 가로 픽셀(변 사이 폭)
const HEX_WORLD_WIDTH = 0.74 // 육각 하나의 월드 가로폭
const SQRT3 = Math.sqrt(3)
const R_WORLD = HEX_WORLD_WIDTH / SQRT3
// 텍스처 한 장이 덮는 월드 크기
const TILE_WORLD_W = COLS * HEX_WORLD_WIDTH
const TILE_WORLD_H = PAIRS * 3 * R_WORLD

function shade(base: Color, delta: number) {
  const hsl = { h: 0, s: 0, l: 0 }
  base.getHSL(hsl, SRGBColorSpace)
  return new Color().setHSL(hsl.h, hsl.s, Math.min(1, Math.max(0, hsl.l + delta)), SRGBColorSpace)
}

function createHexTexture(baseHex: string, lineHex: string, variance: number, anisotropy: number) {
  const r = HEX_PX / SQRT3
  const width = HEX_PX * COLS
  const idealHeight = 3 * r * PAIRS
  const height = Math.round(idealHeight)
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext("2d")
  if (!ctx) return null

  // 반올림한 캔버스 높이에 이상적인 높이를 맞춘다(오차는 1px 미만).
  ctx.scale(1, height / idealHeight)
  ctx.fillStyle = lineHex
  ctx.fillRect(0, 0, width, idealHeight + 2)

  const base = new Color(baseHex)
  const random = seededRandom(20260919)
  const fillRadius = r * 0.965 // 타일 사이 줄눈(이음새)

  function hexPath(cx: number, cy: number) {
    ctx!.beginPath()
    for (let k = 0; k < 6; k++) {
      const angle = Math.PI / 6 + (Math.PI / 3) * k
      const x = cx + fillRadius * Math.cos(angle)
      const y = cy + fillRadius * Math.sin(angle)
      if (k === 0) ctx!.moveTo(x, y)
      else ctx!.lineTo(x, y)
    }
    ctx!.closePath()
  }

  function drawHex(cx: number, cy: number) {
    const color = shade(base, (random() - 0.5) * 2 * variance)
    const fill = `#${color.getHexString()}`
    // 가장자리에서 넘치는 육각은 반대편에도 그려 이음새 없이 반복되게 한다.
    for (const dx of [-width, 0, width]) {
      for (const dy of [-idealHeight, 0, idealHeight]) {
        hexPath(cx + dx, cy + dy)
        ctx!.fillStyle = fill
        ctx!.fill()
        // 타일 윗면의 아주 옅은 하이라이트
        ctx!.lineWidth = 1
        ctx!.strokeStyle = "rgba(255,255,255,0.1)"
        ctx!.stroke()
      }
    }
  }

  for (let pair = 0; pair < PAIRS; pair++) {
    for (let col = 0; col < COLS; col++) {
      drawHex(col * HEX_PX + HEX_PX / 2, pair * 3 * r + r)
      drawHex(col * HEX_PX + HEX_PX, pair * 3 * r + 2.5 * r)
    }
  }

  // 석재 느낌의 잔 노이즈
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  for (let i = 0; i < 2600; i++) {
    ctx.fillStyle = random() > 0.5 ? "rgba(255,255,255,0.035)" : "rgba(0,0,0,0.04)"
    ctx.fillRect(random() * width, random() * height, 1.5, 1.5)
  }

  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.wrapS = RepeatWrapping
  texture.wrapT = RepeatWrapping
  texture.minFilter = LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.anisotropy = anisotropy
  return texture
}


function roundedShape(points: [number, number][], radius: number) {
  const shape = new Shape()
  // 도형의 y축은 월드 -Z다(눕히면 위를 본다)
  const corners = points.map(([x, z]) => [x, -z] as const)
  corners.forEach((corner, i) => {
    const prev = corners[(i + corners.length - 1) % corners.length]
    const next = corners[(i + 1) % corners.length]
    const toward = (other: readonly [number, number]) => {
      const length = Math.hypot(other[0] - corner[0], other[1] - corner[1])
      return [corner[0] + ((other[0] - corner[0]) / length) * radius, corner[1] + ((other[1] - corner[1]) / length) * radius] as const
    }
    const enter = toward(prev)
    const leave = toward(next)
    if (i === 0) shape.moveTo(...enter)
    else shape.lineTo(...enter)
    shape.quadraticCurveTo(corner[0], corner[1], ...leave)
  })
  shape.closePath()
  return shape
}

function slab(layout: OfficeLayout, grow: number, height: number, bevel: number) {
  return new ExtrudeGeometry(roundedShape(floorOutline(layout, grow), 0.42), {
    depth: height - bevel * 2,
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 3,
    curveSegments: 10,
  })
}

/** 육각 타일 상판 + 얇은 원목 테두리 + 짙은 하단 띠. 타일 윗면이 y = 0이다 */
export function OfficeFloor({ layout }: { layout: OfficeLayout }) {
  const gl = useThree((state) => state.gl)
  const anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy())
  const texture = useMemo(() => {
    const next = createHexTexture("#e6d8ce", "#cfbdb0", 0.014, anisotropy)
    // ExtrudeGeometry의 윗면 UV는 도형 좌표(월드 유닛) 그대로라, 타일 한 장 크기로 나누면 된다
    next?.repeat.set(1 / TILE_WORLD_W, 1 / TILE_WORLD_H)
    return next
  }, [anisotropy])
  const parts = useMemo(
    () => ({ top: slab(layout, 0, 0.1, 0), rim: slab(layout, 0.1, 0.26, 0.035), base: slab(layout, 0.07, 0.12, 0) }),
    [layout]
  )
  useEffect(() => () => texture?.dispose(), [texture])
  useEffect(() => () => Object.values(parts).forEach((geometry) => geometry.dispose()), [parts])

  return (
    <group rotation={[-Math.PI / 2, 0, 0]}>
      <mesh geometry={parts.top} position={[0, 0, -0.1]} receiveShadow>
        <meshStandardMaterial map={texture} roughness={0.78} />
      </mesh>
      <mesh geometry={parts.rim} position={[0, 0, -0.24]}>
        <meshStandardMaterial color="#cf995f" roughness={0.6} />
      </mesh>
      <mesh geometry={parts.base} position={[0, 0, -0.36]}>
        <meshStandardMaterial color="#1a2342" roughness={0.6} />
      </mesh>
    </group>
  )
}
