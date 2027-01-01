"use client"

import { useMemo, useRef } from "react"
import { useFrame } from "@react-three/fiber"
import type { Group } from "three"
import { KitMesh } from "@/components/landing/hero-topology/kit-mesh"
import { buildKit } from "@/components/landing/hero-topology/office-kit"

const SPEED = 0.12 // 월드 유닛/초 — 눈길을 끌지 않을 만큼 느리게
const FROM_X = -3
const TO_X = -1.5
const HOME_X = -2

/** 로봇청소기 — 뒤쪽 통로(z)만 천천히 오간다 */
export function TopologyRobotVacuum({ z, calm }: { z: number; calm: boolean }) {
  const group = useRef<Group>(null)
  const travelled = useRef(HOME_X - FROM_X)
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

  useFrame((_, delta) => {
    if (!group.current || calm) return
    const length = TO_X - FROM_X
    travelled.current = (travelled.current + Math.min(delta, 0.05) * SPEED) % (length * 2)
    const back = travelled.current > length
    group.current.position.x = FROM_X + (back ? length * 2 - travelled.current : travelled.current)
    group.current.rotation.y = back ? -Math.PI / 2 : Math.PI / 2
  })

  return (
    <group ref={group} position={[HOME_X, 0, z]} rotation={[0, Math.PI / 2, 0]}>
      <KitMesh geometry={body} cast={false} />
    </group>
  )
}
