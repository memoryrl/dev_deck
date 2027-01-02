"use client"

import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
} from "react"
import { useFrame, useThree } from "@react-three/fiber"
import { Canvas } from "@/components/three/canvas"
import {
  AdditiveBlending,
  CanvasTexture,
  Color,
  MathUtils,
  Vector3,
  type Group,
  type PerspectiveCamera,
} from "three"
import { DESK_KINDS, OfficeRobot, ROBOT_COLORS, type RobotPose } from "@/components/landing/hero-topology/office-robot"
import { useTopologyDark } from "@/components/landing/hero-topology/topology-theme"
import type { DeskKind } from "@/lib/landing/topology-modules"
import { ZoomIn, ZoomOut } from "lucide-react"
import { cn } from "@/lib/utils"

// 홈 사무실과 같은 코드 조립 로봇. 로그인 화면에서는 서서 포인터를 바라본다.
const ROBOT_SCALE_DESKTOP = 1.58
const ROBOT_SCALE_MOBILE = 1.22
const FACE_Y = 1.31

const ROBOT_X_DESKTOP = 0.82
const ROBOT_X_MOBILE = 0
const ROBOT_Y = -1.52

const INTRO_MS = 2200
const LOOK_AT_CLOSE_DESKTOP = new Vector3(ROBOT_X_DESKTOP, ROBOT_Y + FACE_Y * ROBOT_SCALE_DESKTOP, 0)
const LOOK_AT_FAR_DESKTOP = new Vector3(0.38, 0.08, 0)
const LOOK_AT_CLOSE_MOBILE = new Vector3(ROBOT_X_MOBILE, ROBOT_Y + FACE_Y * ROBOT_SCALE_MOBILE, 0)
const LOOK_AT_FAR_MOBILE = new Vector3(ROBOT_X_MOBILE, -0.18, 0)
const CAM_CLOSE_DESKTOP = { x: 0.58, y: 1.22, z: 1.85 }
const CAM_CLOSE_MOBILE = { x: 0, y: 1.18, z: 1.9 }
const CAM_FAR_DESKTOP = { x: 0.12, y: 0.48, z: 5.55 }
const CAM_FAR_MOBILE = { x: 0, y: 0.62, z: 7.4 }
const CAMERA_FOV = 35

const ZOOM_MIN = 0.65
const ZOOM_MAX = 1.7
const ZOOM_STEP = 0.12

const STAGE_LIGHT = "#f6f1e9"
const STAGE_DARK = "#12100e"

type PointerTarget = { x: number; y: number }
type CamPose = { x: number; y: number; z: number }

function pickRandomKind(): DeskKind {
  return DESK_KINDS[Math.floor(Math.random() * DESK_KINDS.length)]
}

const LOOK_YAW = 0.75
const LOOK_PITCH = 0.42
const LOOK_SMOOTH = 7
const WAVE_MS = 1400

function haloColor(kind: DeskKind) {
  return `#${new Color(ROBOT_COLORS[kind].main).lerp(new Color("#ffffff"), 0.35).getHexString()}`
}

function easeOutCubic(t: number) {
  return 1 - Math.pow(1 - t, 3)
}

function LoginRobot({
  pointer,
  kind,
  robotX,
  scale,
}: {
  pointer: MutableRefObject<PointerTarget>
  kind: DeskKind
  robotX: number
  scale: number
}) {
  const groupRef = useRef<Group>(null)
  const lookYaw = useRef<number | null>(0)
  const lookPitch = useRef<number | null>(0)
  const look = useRef({ yaw: 0, pitch: 0 })
  const waveUntil = useRef(0)
  const [pose, setPose] = useState<RobotPose>("idle")
  const { camera, gl } = useThree()
  const faceNdc = useRef(new Vector3())
  const faceY = ROBOT_Y + FACE_Y * scale

  const poke = () => {
    waveUntil.current = performance.now() + WAVE_MS
    setPose("wave")
  }

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime
    faceNdc.current.set(robotX, faceY, 0).project(camera)
    const dx = pointer.current.x - faceNdc.current.x
    const dy = pointer.current.y + faceNdc.current.y
    // 로봇을 π 돌려 카메라를 보게 했으므로 고개 yaw 부호를 뒤집는다.
    const targetYaw = MathUtils.clamp(-dx, -1, 1) * LOOK_YAW
    const targetPitch = MathUtils.clamp(dy, -1, 1) * LOOK_PITCH
    look.current.yaw = MathUtils.damp(look.current.yaw, targetYaw, LOOK_SMOOTH, delta)
    look.current.pitch = MathUtils.damp(look.current.pitch, targetPitch, LOOK_SMOOTH, delta)
    lookYaw.current = look.current.yaw
    lookPitch.current = look.current.pitch

    if (waveUntil.current && performance.now() > waveUntil.current) {
      waveUntil.current = 0
      setPose("idle")
    }

    if (groupRef.current) {
      const breath = Math.sin(t * 1.45)
      groupRef.current.position.y = ROBOT_Y + breath * 0.03
      groupRef.current.rotation.z = Math.sin(t * 0.72) * 0.018
    }
  })

  return (
    <group ref={groupRef} position={[robotX, ROBOT_Y, 0]}>
      <group
        scale={scale}
        rotation={[0, Math.PI, 0]}
        onPointerDown={(event) => {
          event.stopPropagation()
          poke()
        }}
        onPointerOver={() => {
          gl.domElement.style.cursor = "pointer"
        }}
        onPointerOut={() => {
          gl.domElement.style.cursor = "default"
        }}
      >
        <OfficeRobot kind={kind} pose={pose} standing lookYaw={lookYaw} lookPitch={lookPitch} />
      </group>
    </group>
  )
}

function RobotHalo({ color, scale, robotX }: { color: string; scale: number; robotX: number }) {
  const texture = useMemo(() => {
    const size = 256
    const canvas = document.createElement("canvas")
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext("2d")
    if (!ctx) return null
    const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
    gradient.addColorStop(0, "rgba(255,255,255,0.9)")
    gradient.addColorStop(0.35, "rgba(255,255,255,0.4)")
    gradient.addColorStop(0.7, "rgba(255,255,255,0.1)")
    gradient.addColorStop(1, "rgba(255,255,255,0)")
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, size, size)
    return new CanvasTexture(canvas)
  }, [])

  useEffect(() => () => texture?.dispose(), [texture])
  if (!texture) return null

  return (
    <mesh position={[robotX, ROBOT_Y + FACE_Y * scale, -1.6]} scale={[1, 1, 1]} renderOrder={-1}>
      <planeGeometry args={[6.2 * (scale / ROBOT_SCALE_DESKTOP), 6.2 * (scale / ROBOT_SCALE_DESKTOP)]} />
      <meshBasicMaterial
        map={texture}
        color={color}
        transparent
        opacity={0.55}
        blending={AdditiveBlending}
        depthWrite={false}
        toneMapped={false}
      />
    </mesh>
  )
}

function CameraRig({
  zoomRef,
  closeCam,
  farCam,
  lookAtClose,
  lookAtFar,
}: {
  zoomRef: MutableRefObject<number>
  closeCam: CamPose
  farCam: CamPose
  lookAtClose: Vector3
  lookAtFar: Vector3
}) {
  const { camera } = useThree()
  const started = useRef<number | null>(null)
  const lookScratch = useRef(new Vector3())
  const posScratch = useRef(new Vector3())

  useFrame(() => {
    if (started.current === null) started.current = performance.now()
    const elapsed = performance.now() - started.current
    const intro = easeOutCubic(Math.min(1, elapsed / INTRO_MS))
    const zoom = MathUtils.clamp(zoomRef.current, ZOOM_MIN, ZOOM_MAX)

    const baseZ = MathUtils.lerp(closeCam.z, farCam.z, intro)
    const z = baseZ / zoom
    const y = MathUtils.lerp(closeCam.y, farCam.y, intro)
    const x = MathUtils.lerp(closeCam.x, farCam.x, intro)

    posScratch.current.set(x, y, z)
    lookScratch.current.lerpVectors(lookAtClose, lookAtFar, intro)

    camera.position.copy(posScratch.current)
    camera.lookAt(lookScratch.current)
    const persp = camera as PerspectiveCamera
    if (persp.isPerspectiveCamera) {
      persp.fov = CAMERA_FOV
      persp.updateProjectionMatrix()
    }
  })

  return null
}

function ZoomControls({
  zoom,
  onZoomIn,
  onZoomOut,
}: {
  zoom: number
  onZoomIn: () => void
  onZoomOut: () => void
}) {
  return (
    <div className="pointer-events-auto absolute right-4 top-4 z-20 flex flex-col gap-2 md:bottom-8 md:right-6 md:top-auto">
      <button
        type="button"
        aria-label="Zoom in"
        disabled={zoom >= ZOOM_MAX - 0.001}
        onClick={onZoomIn}
        className={cn(
          "flex h-10 w-10 items-center justify-center rounded-full border border-border/70 bg-card/85 text-foreground shadow-sm backdrop-blur-sm transition hover:bg-card disabled:opacity-40"
        )}
      >
        <ZoomIn className="h-4 w-4" />
      </button>
      <button
        type="button"
        aria-label="Zoom out"
        disabled={zoom <= ZOOM_MIN + 0.001}
        onClick={onZoomOut}
        className={cn(
          "flex h-10 w-10 items-center justify-center rounded-full border border-border/70 bg-card/85 text-foreground shadow-sm backdrop-blur-sm transition hover:bg-card disabled:opacity-40"
        )}
      >
        <ZoomOut className="h-4 w-4" />
      </button>
    </div>
  )
}

export function LoginRobotScene() {
  const dark = useTopologyDark()
  const [kind] = useState(pickRandomKind)
  const stage = dark ? STAGE_DARK : STAGE_LIGHT
  const rimColor = useMemo(() => haloColor(kind), [kind])
  const canvasHost = useRef<HTMLDivElement>(null)
  const pointer = useRef<PointerTarget>({ x: 0, y: 0 })
  const zoomRef = useRef(1)
  const [zoom, setZoom] = useState(1)
  const [isMobile, setIsMobile] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches
  )
  const pinchStart = useRef<{ dist: number; zoom: number } | null>(null)

  const robotX = isMobile ? ROBOT_X_MOBILE : ROBOT_X_DESKTOP
  const robotScale = isMobile ? ROBOT_SCALE_MOBILE : ROBOT_SCALE_DESKTOP
  const closeCam = isMobile ? CAM_CLOSE_MOBILE : CAM_CLOSE_DESKTOP
  const farCam = isMobile ? CAM_FAR_MOBILE : CAM_FAR_DESKTOP
  const lookAtClose = isMobile ? LOOK_AT_CLOSE_MOBILE : LOOK_AT_CLOSE_DESKTOP
  const lookAtFar = isMobile ? LOOK_AT_FAR_MOBILE : LOOK_AT_FAR_DESKTOP

  const applyZoom = useCallback((next: number) => {
    const clamped = MathUtils.clamp(next, ZOOM_MIN, ZOOM_MAX)
    zoomRef.current = clamped
    setZoom(clamped)
  }, [])

  const setPointerFromClient = useCallback((clientX: number, clientY: number) => {
    const el = canvasHost.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return
    pointer.current.x = ((clientX - rect.left) / rect.width) * 2 - 1
    pointer.current.y = ((clientY - rect.top) / rect.height) * 2 - 1
  }, [])

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)")
    const sync = () => setIsMobile(mq.matches)
    sync()
    mq.addEventListener("change", sync)
    return () => mq.removeEventListener("change", sync)
  }, [])

  useEffect(() => {
    const onMove = (event: PointerEvent) => {
      setPointerFromClient(event.clientX, event.clientY)
    }
    const onWheel = (event: WheelEvent) => {
      const target = event.target as HTMLElement | null
      if (target?.closest("[data-login-card]")) return
      event.preventDefault()
      const delta = event.deltaY > 0 ? -ZOOM_STEP * 0.55 : ZOOM_STEP * 0.55
      applyZoom(zoomRef.current + delta)
    }
    const touchDist = (touches: TouchList) => {
      const a = touches[0]
      const b = touches[1]
      return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)
    }
    const onTouchStart = (event: TouchEvent) => {
      if (event.touches.length === 1) {
        setPointerFromClient(event.touches[0].clientX, event.touches[0].clientY)
      }
      if (event.touches.length === 2) {
        pinchStart.current = { dist: touchDist(event.touches), zoom: zoomRef.current }
      }
    }
    const onTouchMove = (event: TouchEvent) => {
      if (event.touches.length === 1) {
        setPointerFromClient(event.touches[0].clientX, event.touches[0].clientY)
        return
      }
      if (event.touches.length !== 2 || !pinchStart.current) return
      event.preventDefault()
      const dist = touchDist(event.touches)
      const ratio = dist / Math.max(1, pinchStart.current.dist)
      applyZoom(pinchStart.current.zoom * ratio)
    }
    const onTouchEnd = () => {
      if (!pinchStart.current) return
      pinchStart.current = null
    }

    window.addEventListener("pointerdown", onMove, { passive: true })
    window.addEventListener("pointermove", onMove, { passive: true })
    window.addEventListener("wheel", onWheel, { passive: false })
    window.addEventListener("touchstart", onTouchStart, { passive: true })
    window.addEventListener("touchmove", onTouchMove, { passive: false })
    window.addEventListener("touchend", onTouchEnd)
    window.addEventListener("touchcancel", onTouchEnd)
    return () => {
      window.removeEventListener("pointerdown", onMove)
      window.removeEventListener("pointermove", onMove)
      window.removeEventListener("wheel", onWheel)
      window.removeEventListener("touchstart", onTouchStart)
      window.removeEventListener("touchmove", onTouchMove)
      window.removeEventListener("touchend", onTouchEnd)
      window.removeEventListener("touchcancel", onTouchEnd)
    }
  }, [applyZoom, setPointerFromClient])

  return (
    <div ref={canvasHost} className="absolute inset-0">
      <div className="absolute inset-0" aria-hidden>
        <Canvas
          camera={{
            position: [closeCam.x, closeCam.y, closeCam.z],
            fov: CAMERA_FOV,
            near: 0.1,
            far: 50,
          }}
          dpr={[1, 1.75]}
          gl={{
            antialias: true,
            alpha: false,
            powerPreference: "high-performance",
            failIfMajorPerformanceCaveat: false,
          }}
          style={{ width: "100%", height: "100%", display: "block", background: stage, touchAction: "none" }}
          onCreated={({ camera, gl }) => {
            camera.lookAt(lookAtClose)
            gl.setClearColor(new Color(stage), 1)
          }}
        >
          <color attach="background" args={[stage]} />
          <ambientLight intensity={dark ? 0.75 : 0.85} />
          <directionalLight position={[2.8, 3.6, 3.2]} intensity={dark ? 1.85 : 2.25} color="#fff7ea" />
          <directionalLight position={[-2.4, 1.8, 1.6]} intensity={0.7} color="#9eb8c8" />
          <pointLight position={[robotX, 1.2, 1.6]} intensity={dark ? 0.7 : 0.45} color="#c4a574" distance={7} />
          {dark ? (
            <>
              <directionalLight position={[-3.2, 2.4, -2.6]} intensity={2.4} color={rimColor} />
              <directionalLight position={[3.6, 2.0, -2.4]} intensity={2.0} color={rimColor} />
              <RobotHalo color={rimColor} scale={robotScale} robotX={robotX} />
            </>
          ) : null}
          <CameraRig
            zoomRef={zoomRef}
            closeCam={closeCam}
            farCam={farCam}
            lookAtClose={lookAtClose}
            lookAtFar={lookAtFar}
          />
          <Suspense fallback={null}>
            <LoginRobot pointer={pointer} kind={kind} robotX={robotX} scale={robotScale} />
          </Suspense>
        </Canvas>
      </div>
      <ZoomControls
        zoom={zoom}
        onZoomIn={() => applyZoom(zoomRef.current + ZOOM_STEP)}
        onZoomOut={() => applyZoom(zoomRef.current - ZOOM_STEP)}
      />
    </div>
  )
}
