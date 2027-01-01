"use client"

import { useEffect, useMemo, useRef } from "react"
import { Html, useAnimations, useGLTF } from "@react-three/drei"
import { useFrame, useThree } from "@react-three/fiber"
import { SkeletonUtils } from "three-stdlib"
import {
  Bone,
  Color,
  Euler,
  MathUtils,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
  type Group,
  type Material,
  type Mesh,
  type MeshBasicMaterial,
} from "three"

const FACE_DESK = 0
const TURN_SPEED = 7.5

// public/models/robot.glb: quaternius.itch.io/lowpoly-robot (CC0) — FBX를
// FBX2glTF로 변환. 바인드 포즈 기준 키가 약 4.5유닛이라 책상 스케일에 맞춰
// 축소하고, 변환 과정에서 로봇이 뒤(-Z)를 보게 나와 데스크 좌표계의 "정면"
// (+Z, 사용자)에 맞추는 보정 회전을 더한다.
// 모니터는 책상 로컬 -Z, 스툴/로봇은 +Z. 바깥 그룹 yaw + 보정 π가 실제 시선이다.
// idle yaw=0 → 시선 -Z(모니터). 선택되면 부모 좌표에서 실제 카메라를 향해 돈다.
const MODEL_URL = "/models/robot.glb"
const MODEL_SCALE = 0.17
const MODEL_FACING_OFFSET = Math.PI
export const IDLE_CLIP = "RobotArmature|Robot_Idle"
export const GREET_CLIP = "RobotArmature|Robot_Wave"
export const JUMP_CLIP = "RobotArmature|Robot_Jump"
export const WALK_CLIP = "RobotArmature|Robot_Walking"
export const RUN_CLIP = "RobotArmature|Robot_Running"

export type RobotSkin = { main: string; grey: string; black: string }

// 모듈 틴트(espresso 등)를 그대로 입히면 몸통 Black 재질이 거의 검정이라 책상마다
// 구분이 안 된다. 책상 순서대로 고른 고정 팔레트라 새로고침해도 색이 바뀌지 않는다.
const ROBOT_SKINS: RobotSkin[] = [
  { main: "#e08a3c", grey: "#d7c4a6", black: "#8d5328" },
  { main: "#3b90d0", grey: "#b0c9db", black: "#2a5f8a" },
  { main: "#5ea85a", grey: "#c3d4b4", black: "#3c6d3a" },
  { main: "#d45c72", grey: "#e0b8c0", black: "#8a3548" },
  { main: "#7b6ad4", grey: "#c8c0e4", black: "#4a427c" },
  { main: "#d9a12e", grey: "#e6d5a4", black: "#8a6a1e" },
  { main: "#2eada0", grey: "#a8d4ce", black: "#1f6f68" },
  { main: "#d46b38", grey: "#e2c2a8", black: "#8a4524" },
  { main: "#4d7ad4", grey: "#b4c4e4", black: "#33508c" },
  { main: "#c4529a", grey: "#ddb4cc", black: "#7a3360" },
  { main: "#7aa83c", grey: "#c8d6a8", black: "#4a6c24" },
  { main: "#3cb8d4", grey: "#a8d4e0", black: "#247888" },
]

export function skinFor(index: number): RobotSkin {
  return ROBOT_SKINS[index % ROBOT_SKINS.length]
}

// 요청사항: 예전 상자 로봇 시절 몸통을 휘감던 고리 3개(haloRef)는 실제 glTF
// 모델의 어깨/머리 높이와 어긋나 클릭 시 카메라가 가까이 붙으면 "머리 위에 원반이
// 뜬 것처럼" 보였다 — 발밑 스포트라이트 링만 남긴다.
function RobotHighlight({ color, soft = false }: { color: string; soft?: boolean }) {
  const ringRef = useRef<Mesh>(null)
  const washRef = useRef<Mesh>(null)

  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const pulse = 1 + Math.sin(t * 3.4) * (soft ? 0.04 : 0.06)
    ringRef.current?.scale.set(pulse, pulse, 1)
    const wash = washRef.current?.material as MeshBasicMaterial | undefined
    if (wash) wash.opacity = (soft ? 0.12 : 0.16) + Math.sin(t * 3.4) * 0.07
  })

  return (
    <group>
      <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
        <ringGeometry args={[0.38, 0.5, 48]} />
        <meshBasicMaterial color={color} transparent opacity={soft ? 0.7 : 0.95} depthWrite={false} />
      </mesh>
      <mesh ref={washRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0]}>
        <ringGeometry args={[0.5, 0.82, 48]} />
        <meshBasicMaterial color={color} transparent opacity={soft ? 0.14 : 0.2} depthWrite={false} />
      </mesh>
    </group>
  )
}

function tintClone(material: Material, skin: RobotSkin): Material {
  const cloned = material.clone()
  if (!(cloned instanceof MeshStandardMaterial)) return cloned
  if (cloned.name === "Main") cloned.color = new Color(skin.main)
  else if (cloned.name === "Grey") cloned.color = new Color(skin.grey)
  else if (cloned.name === "Black") {
    // 눈/바이저(Black)가 무광 평면이라 밋밋해 보인다는 피드백 — 광택 있는 렌즈처럼
    // roughness를 낮추고 metalness를 올려 조명 방향에 또렷한 하이라이트가 지도록
    // 해서 입체감을 준다.
    cloned.color = new Color(skin.black)
    cloned.roughness = 0.12
    cloned.metalness = 0.7
  }
  return cloned
}

// FBX2glTF 변환 과정의 알려진 버그: Hand.L/Hand.R 스킨드 메시 노드에 잘못된 Y
// translation(원본 기준 약 2.37)이 그대로 남아, 손 메시가 몸통에서 붕 떠 보인다.
// 스킨 계산(관절 가중치)은 그대로 두고 노드 자체의 위치만 원점으로 되돌린다.
const FLOATING_MESH_NAMES = new Set(["Hand.L", "Hand.R"])

const CLAP_BONE_NAMES = ["Shoulder.L", "Shoulder.R", "UpperArm.L", "UpperArm.R", "LowerArm.L", "LowerArm.R"] as const
const _clapEuler = new Euler()
const _clapQuat = new Quaternion()

type ClapBone = { bone: Bone; bind: Quaternion }

// GLTFLoader는 노드 이름에서 "."을 지운다(Shoulder.L → ShoulderL). 점을 빼고 비교해
// 어느 쪽 표기로 로드돼도 원래 이름(CLAP_BONE_NAMES) 키로 찾는다.
const stripDots = (name: string) => name.replace(/\./g, "")

function findClapBones(root: Group) {
  const want = new Map<string, string>(CLAP_BONE_NAMES.map((name) => [stripDots(name), name]))
  const found: Record<string, ClapBone> = {}
  root.traverse((obj) => {
    if (!(obj as Bone).isBone) return
    const key = want.get(stripDots(obj.name))
    if (!key || found[key]) return
    found[key] = { bone: obj as Bone, bind: (obj as Bone).quaternion.clone() }
  })
  return found
}

function applyBoneDelta(entry: ClapBone | undefined, x: number, y: number, z: number) {
  if (!entry) return
  entry.bone.quaternion.copy(entry.bind).multiply(_clapQuat.setFromEuler(_clapEuler.set(x, y, z)))
}

export function RobotModel({
  skin,
  clip,
  timeScale = 1,
  clap = false,
  clapPhase = 0,
}: {
  skin: RobotSkin
  /** 재생할 애니메이션 클립 이름 — 바뀌면 이전 클립에서 크로스페이드한다 */
  clip: string
  timeScale?: number
  /** idle 클립 위에 팔 뼈를 덮어 가슴 앞에서 박수치게 한다 */
  clap?: boolean
  clapPhase?: number
}) {
  const { scene, animations } = useGLTF(MODEL_URL)
  const clonedScene = useMemo(() => SkeletonUtils.clone(scene) as Group, [scene])
  const clapBones = useMemo(() => findClapBones(clonedScene), [clonedScene])
  const { actions } = useAnimations(animations, clonedScene)

  useEffect(() => {
    // glTF에서 다중 프리미티브 메시(머티리얼이 2개 이상)는 노드 이름을 가진 Group으로
    // 감싸지고 실제 Mesh는 그 자식이라 이름이 다르다 — isMesh로 거르기 전에 이름부터 확인.
    clonedScene.traverse((child) => {
      if (FLOATING_MESH_NAMES.has(child.name)) child.visible = false
    })
  }, [clonedScene])

  useEffect(() => {
    clonedScene.traverse((child) => {
      const mesh = child as Mesh
      if (!mesh.isMesh) return
      mesh.material = Array.isArray(mesh.material)
        ? mesh.material.map((mat) => tintClone(mat, skin))
        : tintClone(mesh.material, skin)
    })
  }, [clonedScene, skin])

  useEffect(() => {
    const action = actions[clip]
    if (!action) return
    action.reset().fadeIn(0.2).play()
    action.setEffectiveTimeScale(timeScale)
    return () => {
      action.fadeOut(0.2)
    }
  }, [actions, clip, timeScale])

  // useAnimations의 mixer 갱신이 같은 컴포넌트에서 먼저 구독돼 먼저 돈다 → idle이 팔을 쓴 뒤
  // 바인드 포즈 기준으로 가슴 앞 박수를 덮어쓴다. priority를 0보다 크게 주면 R3F가 자동
  // 렌더링을 멈추므로(수동 gl.render 필요) 기본 우선순위와 구독 순서에 맡긴다.
  useFrame(({ clock }) => {
    if (!clap) return
    const beat = Math.sin(clock.elapsedTime * 13 + clapPhase)
    const close = (beat + 1) * 0.5
    const inward = 0.42 + close * 0.55
    applyBoneDelta(clapBones["Shoulder.L"], 0.12, 0, 0.22)
    applyBoneDelta(clapBones["Shoulder.R"], 0.12, 0, -0.22)
    applyBoneDelta(clapBones["UpperArm.L"], 1.05, 0.18, inward)
    applyBoneDelta(clapBones["UpperArm.R"], 1.05, -0.18, -inward)
    applyBoneDelta(clapBones["LowerArm.L"], 1.35 + close * 0.18, 0.08, 0.12)
    applyBoneDelta(clapBones["LowerArm.R"], 1.35 + close * 0.18, -0.08, -0.12)
  })

  return (
    <group scale={MODEL_SCALE} rotation={[0, MODEL_FACING_OFFSET, 0]}>
      <primitive object={clonedScene} />
    </group>
  )
}

export function TopologyRobot({
  skinIndex = 0,
  active,
  hovered = false,
  showSpeech = true,
  clap = false,
  clapPhase = 0,
  guideTitle,
  guideDescription,
}: {
  skinIndex?: number
  active: boolean
  hovered?: boolean
  showSpeech?: boolean
  clap?: boolean
  clapPhase?: number
  guideTitle: string
  guideDescription: string
}) {
  const groupRef = useRef<Group>(null)
  const facing = useRef(FACE_DESK)
  const lookScratch = useRef(new Vector3())
  const { camera } = useThree()
  const skin = useMemo(() => skinFor(skinIndex), [skinIndex])
  const highlight = skin.main

  useFrame((_, delta) => {
    const group = groupRef.current
    if (!group) return
    let target = FACE_DESK
    if (active) {
      // 부모(좌석) 좌표에서 카메라를 본다. 로봇 자신의 yaw를 포함하면 목표각이
      // 매 프레임 따라가며 흔들린다. 시선은 로컬 -Z이므로 atan2(-x, -z).
      const parent = group.parent
      if (parent) {
        const local = lookScratch.current
        local.copy(camera.position)
        parent.worldToLocal(local)
        target = Math.atan2(-local.x, -local.z)
      }
    }
    const current = facing.current
    const shortest = Math.atan2(Math.sin(target - current), Math.cos(target - current))
    facing.current = MathUtils.damp(current, current + shortest, TURN_SPEED, delta)
    group.rotation.y = facing.current
  })

  return (
    <group ref={groupRef} rotation={[0, FACE_DESK, 0]}>
      {active || hovered ? <RobotHighlight color={highlight} soft={hovered && !active} /> : null}
      {active ? <pointLight color={highlight} intensity={1.4} distance={2.4} position={[0, 0.7, 0.2]} /> : null}

      <RobotModel
        skin={skin}
        clip={active ? GREET_CLIP : IDLE_CLIP}
        clap={clap}
        clapPhase={clapPhase}
      />

      {active && showSpeech ? <RobotSpeech title={guideTitle} detail={guideDescription} /> : null}
    </group>
  )
}

/** 로봇 머리 위 만화 말풍선 — 로봇 발 위치(그룹 원점) 기준으로 띄운다 */
export function RobotSpeech({
  title,
  detail,
  above = false,
}: {
  title: string
  detail: string
  /** 머리를 가리지 않게 말풍선 아래 끝을 머리 꼭대기에 맞춘다 */
  above?: boolean
}) {
  return (
    <Html
      position={[0, 1.68, 0.12]}
      center
      occlude={false}
      zIndexRange={[40, 0]}
      wrapperClass="topology-speech-html"
      className="pointer-events-none select-none"
    >
      <div className={above ? "topology-speech-above" : undefined}>
        <div className="topology-speech">
          <p className="topology-speech-text">
            <span className="topology-speech-title">{title}</span>
            <span className="topology-speech-detail">{detail}</span>
          </p>
          <span className="topology-speech-tail" aria-hidden />
        </div>
      </div>
    </Html>
  )
}

useGLTF.preload(MODEL_URL)
