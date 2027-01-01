"use client"

import { useEffect } from "react"
import type { Finish, KitGeometry } from "@/components/landing/hero-topology/office-kit"

/** Kit으로 합친 덩어리를 재질별 메시로 그린다 */
export function KitMesh({ geometry, cast = true, receive = true }: { geometry: KitGeometry; cast?: boolean; receive?: boolean }) {
  useEffect(() => () => Object.values(geometry).forEach((item) => item?.dispose()), [geometry])
  return (
    <>
      {(Object.keys(geometry) as Finish[]).map((finish) => (
        <mesh key={finish} geometry={geometry[finish]} castShadow={cast && finish !== "glow"} receiveShadow={receive && finish !== "glow"}>
          {finish === "glow" ? (
            <meshBasicMaterial vertexColors />
          ) : (
            <meshStandardMaterial vertexColors roughness={finish === "gloss" ? 0.32 : 0.86} />
          )}
        </mesh>
      ))}
    </>
  )
}
