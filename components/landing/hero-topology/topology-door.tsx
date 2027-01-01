"use client"

import { useRef, type MutableRefObject } from "react"
import { useFrame } from "@react-three/fiber"
import { MathUtils, type Group } from "three"

export const DOOR_WIDTH = 0.9
export const DOOR_HEIGHT = 1.98
const FRAME_T = 0.08
const LEAF_T = 0.05
const LEAF_H = 1.72
// 바깥(-X)으로 열리는 최대 각도. 로봇이 -X 방향으로 걸어 나가며 미는 모양이 된다.
const OPEN_ANGLE = -1.75
const SWING_SPEED = 6

/**
 * 왼쪽 벽(YZ 평면)에 붙는 출입문. 문짝은 -Z 쪽 모서리를 힌지로 삼아 `openRef` 값
 * (0=닫힘, 1=열림)을 향해 매 프레임 감쇠 회전한다 — 안내 로봇이 문 앞에 다가오면 열리고,
 * 나간 뒤 닫힌다. 문 위에는 빛이 드는 작은 창을 둔다. 벽은 방 쪽에서 이 자리를 비워 둔다.
 */
export function TopologyDoor({
  position,
  openRef,
  dark,
}: {
  position: [number, number, number]
  openRef: MutableRefObject<number>
  dark: boolean
}) {
  const leafRef = useRef<Group>(null)
  const angle = useRef(0)

  useFrame((_, delta) => {
    const leaf = leafRef.current
    if (!leaf) return
    angle.current = MathUtils.damp(angle.current, openRef.current * OPEN_ANGLE, SWING_SPEED, delta)
    leaf.rotation.y = angle.current
  })

  const half = DOOR_WIDTH / 2
  return (
    <group position={position}>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[0, DOOR_HEIGHT / 2, side * (half + FRAME_T / 2)]}>
          <boxGeometry args={[FRAME_T + 0.12, DOOR_HEIGHT, FRAME_T]} />
          <meshStandardMaterial color="#fbf6f2" roughness={0.8} />
        </mesh>
      ))}
      {[LEAF_H + FRAME_T / 2, DOOR_HEIGHT + FRAME_T / 2].map((y) => (
        <mesh key={y} position={[0, y, 0]}>
          <boxGeometry args={[FRAME_T + 0.12, FRAME_T, DOOR_WIDTH + FRAME_T * 2]} />
          <meshStandardMaterial color="#fbf6f2" roughness={0.8} />
        </mesh>
      ))}
      <mesh position={[0, (LEAF_H + DOOR_HEIGHT) / 2 + FRAME_T / 2, 0]}>
        <boxGeometry args={[0.02, DOOR_HEIGHT - LEAF_H, DOOR_WIDTH]} />
        <meshBasicMaterial color={dark ? "#33589c" : "#fff8e4"} />
      </mesh>

      <group ref={leafRef} position={[0, 0, -half]}>
        <mesh position={[0, LEAF_H / 2, half]}>
          <boxGeometry args={[LEAF_T, LEAF_H - 0.02, DOOR_WIDTH - 0.02]} />
          <meshStandardMaterial color="#c08a55" roughness={0.6} />
        </mesh>
        {[1, -1].map((side) => (
          <mesh key={side} position={[side * (LEAF_T / 2 + 0.02), 0.88, DOOR_WIDTH - 0.12]}>
            <boxGeometry args={[0.04, 0.16, 0.035]} />
            <meshStandardMaterial color="#4a3a2c" roughness={0.35} />
          </mesh>
        ))}
      </group>
    </group>
  )
}
