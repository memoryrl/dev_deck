"use client"

import { useEffect, useMemo, useRef, useState, type MutableRefObject, type RefObject } from "react"
import { useFrame, useThree } from "@react-three/fiber"
import { OrbitControls } from "@react-three/drei"
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib"
import { MathUtils, PMREMGenerator, Vector3, type OrthographicCamera, type PointLight } from "three"
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js"
import { Canvas } from "@/components/three/canvas"
import { OfficeDesk } from "@/components/landing/hero-topology/office-desk"
import { computeLayout, HALF_W, HOME_DIRECTION, homeZoom, labelAnchor, WALL_T, type OfficeLayout } from "@/components/landing/hero-topology/office-layout"
import { OfficeRoom } from "@/components/landing/hero-topology/office-room"
import { TopologyDoor } from "@/components/landing/hero-topology/topology-door"
import { buildEscortPath, TopologyEscortRobot } from "@/components/landing/hero-topology/topology-escort-robot"
import { OfficeFloor } from "@/components/landing/hero-topology/topology-floor"
import { TopologyRobotVacuum } from "@/components/landing/hero-topology/topology-robot-vacuum"
import { useTopologyDark } from "@/components/landing/hero-topology/topology-theme"
import { wheelPassesToPageScroll } from "@/components/landing/hero-topology/topology-wheel"
import { prefersReducedMotion } from "@/lib/landing/escort-bus"
import type { TopologyData } from "@/lib/landing/topology-modules"

const CAMERA_DISTANCE = 30
// 고른 로봇에게 다가가는 배율, 확대·축소 한계(모두 홈 구도 기준)
const SELECT_ZOOM = 2.2
const ZOOM_RANGE = [0.6, 5] as const
/** 고른 로봇을 볼 때의 시선 높이 — 머리 위로 말풍선 자리가 남는다 */
const SELECT_EYE_Y = 1.75
const ESCORT_ZOOM = 1.35
const MOVE_SECONDS = 0.6

// 문서가 백그라운드 탭으로 가려지면(document.hidden) 씬이 보이지 않아도
// requestAnimationFrame 자체는 계속 돌 수 있다 — frameloop를 꺼서 완전히 멈춘다.
function useDocumentVisible() {
  const [visible, setVisible] = useState(() => typeof document === "undefined" || !document.hidden)
  useEffect(() => {
    const onChange = () => setVisible(!document.hidden)
    document.addEventListener("visibilitychange", onChange)
    return () => document.removeEventListener("visibilitychange", onChange)
  }, [])
  return visible
}

type View = { azimuth: number; polar: number; zoom: number; target: Vector3 }

const HOME_AZIMUTH = Math.atan2(HOME_DIRECTION[0], HOME_DIRECTION[2])
const HOME_POLAR = Math.acos(HOME_DIRECTION[1])

/** 카메라 한 대를 맡는다 — 홈 구도, 고른 로봇에게 다가가기, 확대·축소, 안내 로봇 따라가기. 드래그 회전은 언제나 이긴다 */
function CameraRig({
  layout,
  selectedId,
  free,
  resetKey,
  calm,
  controlsRef,
  escortRef,
  zoomRef,
  escorting,
}: {
  layout: OfficeLayout
  selectedId: string | null
  free: boolean
  resetKey: number
  calm: boolean
  controlsRef: RefObject<OrbitControlsImpl | null>
  escortRef: MutableRefObject<Vector3 | null>
  zoomRef?: MutableRefObject<((factor: number) => void) | null>
  escorting: boolean
}) {
  const canvas = useThree((state) => state.gl.domElement)
  const camera = useThree((state) => state.camera) as OrthographicCamera
  const size = useThree((state) => state.size)
  const connected = useThree((state) => state.events.connected)
  const move = useRef<{ from: View; to: View; t: number } | null>(null)
  const base = homeZoom(layout, size.width, size.height)

  function apply(view: View) {
    const controls = controlsRef.current
    const sin = Math.sin(view.polar)
    camera.position
      .set(Math.sin(view.azimuth) * sin, Math.cos(view.polar), Math.cos(view.azimuth) * sin)
      .multiplyScalar(CAMERA_DISTANCE)
      .add(view.target)
    camera.zoom = view.zoom
    camera.lookAt(view.target)
    camera.updateProjectionMatrix()
    controls?.target.copy(view.target)
  }

  function current(): View {
    const target = controlsRef.current?.target.clone() ?? new Vector3(...layout.target)
    const offset = camera.position.clone().sub(target)
    return { azimuth: Math.atan2(offset.x, offset.z), polar: Math.acos(MathUtils.clamp(offset.y / offset.length(), -1, 1)), zoom: camera.zoom, target }
  }

  /** 고른 로봇이 있으면 그 로봇 앞, 없으면 홈 구도 */
  function viewFor(from: View): View {
    const seat = selectedId ? layout.seats.get(selectedId) : null
    if (!seat) return { azimuth: HOME_AZIMUTH, polar: HOME_POLAR, zoom: base, target: new Vector3(...layout.target) }
    // 돌려 둔 각도는 되도록 지키되, 모니터나 벽에 로봇이 가리는 뒤쪽·바닥 쪽에서는 앞으로 돌아 나온다
    const turned = Math.atan2(Math.sin(from.azimuth - HOME_AZIMUTH), Math.cos(from.azimuth - HOME_AZIMUTH))
    return {
      azimuth: HOME_AZIMUTH + MathUtils.clamp(turned, -0.9, 0.7),
      polar: MathUtils.clamp(from.polar, 0.75, 1.2),
      zoom: base * SELECT_ZOOM,
      target: new Vector3(seat.chair[0], SELECT_EYE_Y, seat.chair[2]),
    }
  }

  /** 시선이 방을 벗어나지 않게 묶는다. 처음 크기에 가까울수록 좁아져서, 다 줄이면 방이 저절로 가운데로 온다 */
  function keepInRoom(target: Vector3, zoom: number) {
    const reach = MathUtils.clamp(zoom / base - 1, 0, 1)
    const [x, y, z] = layout.target
    return target.set(
      MathUtils.clamp(target.x, x - HALF_W * reach, x + HALF_W * reach),
      MathUtils.clamp(target.y, y - 1.5 * reach, y + 1.5 * reach),
      MathUtils.clamp(target.z, z - layout.halfD * reach, z + layout.halfD * reach)
    )
  }

  function moveTo(to: View) {
    const from = current()
    // 한 바퀴 넘게 돌려 두었어도 가까운 쪽으로 되감는다
    from.azimuth = to.azimuth + Math.atan2(Math.sin(from.azimuth - to.azimuth), Math.cos(from.azimuth - to.azimuth))
    if (calm) apply(to)
    else move.current = { from, to, t: 0 }
  }

  // 크기가 바뀌면(크게 보기 전환 포함) 홈 구도를 새 크기에 바로 맞춘다
  useEffect(() => {
    move.current = null
    const controls = controlsRef.current
    if (controls) {
      controls.minZoom = base * ZOOM_RANGE[0]
      controls.maxZoom = base * ZOOM_RANGE[1]
    }
    apply(viewFor({ azimuth: HOME_AZIMUTH, polar: HOME_POLAR, zoom: base, target: new Vector3() }))
    canvas.dataset.homeZoom = String(base)
    canvas.dataset.maxZoom = String(base * ZOOM_RANGE[1])
    canvas.dataset.zoom = String(camera.zoom)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base, layout, free])

  const mounted = useRef(false)
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true
      return
    }
    moveTo(viewFor(current()))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, resetKey])

  // +/- 버튼. 연달아 누르면 가던 목표에서 이어 간다
  useEffect(() => {
    if (!zoomRef) return
    zoomRef.current = (factor) => {
      const goal = move.current?.to ?? current()
      const zoom = MathUtils.clamp(goal.zoom * factor, base * ZOOM_RANGE[0], base * ZOOM_RANGE[1])
      moveTo({ ...goal, zoom, target: keepInRoom(goal.target.clone(), zoom) })
    }
    return () => {
      zoomRef.current = null
    }
  })

  useEffect(() => {
    const controls = controlsRef.current
    if (!controls) return
    const cancel = () => {
      move.current = null
    }
    controls.addEventListener("start", cancel)
    // 홈에서는 세로로 쓸면 페이지가 스크롤되고, 가로로 끌면 방이 돈다
    const element = controls.domElement
    if (element) element.style.touchAction = free ? "none" : "pan-y"
    // 홈 배율에서 아래로 굴리거나 최대에서 위로 굴리면 페이지 스크롤로 넘긴다. 안내 중에도 막지 않는다
    const holdWheel = (event: WheelEvent) => {
      canvas.dataset.zoom = String(camera.zoom)
      if (wheelPassesToPageScroll(event, canvas, { free, escort: escorting })) {
        event.stopPropagation()
        return
      }
      event.preventDefault()
      // OrbitControls는 이벤트 한 번마다 같은 비율로 확대한다. 마우스 휠은 시원하게, 촘촘히 들어오는
      // 트랙패드 스크롤과 핀치(ctrlKey + 작은 값)는 손가락 움직임만큼만 반응하도록 이동량에 맞춘다
      const amount = Math.abs(event.deltaY) * (event.deltaMode === 1 ? 33 : 1)
      controls.zoomSpeed = MathUtils.clamp(amount / (event.ctrlKey && amount < 40 ? 5 : 80), 0.05, 2)
    }
    element?.addEventListener("wheel", holdWheel, { capture: true, passive: false })
    return () => {
      controls.removeEventListener("start", cancel)
      element?.removeEventListener("wheel", holdWheel, { capture: true })
    }
    // OrbitControls는 이벤트 요소가 바뀌면 다시 연결하며 touch-action을 none으로 되돌린다 — 그때마다 다시 건다
  }, [camera, canvas, controlsRef, escorting, free, connected])

  useFrame((_, delta) => {
    // 확대해서 방이 캔버스 끝에 잘릴 때만 가장자리를 부드럽게 지운다(globals.css)
    canvas.dataset.zoom = String(camera.zoom)
    canvas.classList.toggle("topology-zoomed", !free && camera.zoom > base * 1.08)
    const escort = escortRef.current
    if (escort && free) {
      move.current = null
      const view = current()
      const k = 1 - Math.exp(-5 * Math.min(delta, 0.05))
      view.target.lerp(new Vector3(escort.x, escort.y + 1, escort.z), k)
      view.zoom = MathUtils.lerp(view.zoom, base * ESCORT_ZOOM, k)
      apply(view)
      return
    }
    const step = move.current
    if (!step) {
      const controls = controlsRef.current
      if (!controls) return
      const before = controls.target.clone()
      // 시선만 옮기면 각도가 틀어지므로 카메라도 같은 만큼 옮긴다
      camera.position.add(keepInRoom(controls.target, camera.zoom).clone().sub(before))
      return
    }
    step.t = Math.min(1, step.t + delta / MOVE_SECONDS)
    const k = 1 - (1 - step.t) ** 3
    apply({
      azimuth: MathUtils.lerp(step.from.azimuth, step.to.azimuth, k),
      polar: MathUtils.lerp(step.from.polar, step.to.polar, k),
      zoom: MathUtils.lerp(step.from.zoom, step.to.zoom, k),
      target: step.from.target.clone().lerp(step.to.target, k),
    })
    if (step.t >= 1) move.current = null
  })
  // 주의: useFrame에 0보다 큰 우선순위를 주면 r3f가 수동 렌더 모드가 되어 캔버스가 빈다.

  return null
}

/** 로봇 머리 위 좌표를 화면 %로 바꿔 DOM 라벨을 옮긴다 */
function LabelProjector({ layout, labels }: { layout: OfficeLayout; labels: MutableRefObject<Map<string, HTMLElement>> }) {
  const point = useRef(new Vector3())
  useFrame(({ camera }) => {
    for (const [id, element] of labels.current) {
      const seat = layout.seats.get(id)
      if (!seat) continue
      point.current.set(...labelAnchor(seat)).project(camera)
      // 확대하면 화면 밖 책상의 라벨이 본문 위로 떠다니지 않게 숨긴다
      element.style.visibility = Math.abs(point.current.x) > 0.96 || Math.abs(point.current.y) > 0.96 ? "hidden" : ""
      element.style.left = `${(point.current.x * 50 + 50).toFixed(2)}%`
      element.style.top = `${(50 - point.current.y * 50).toFixed(2)}%`
    }
  })
  return null
}

function Lights({ dark, layout, moving, calm }: { dark: boolean; layout: OfficeLayout; moving: boolean; calm: boolean }) {
  const gl = useThree((state) => state.gl)
  const scene = useThree((state) => state.scene)
  useEffect(() => {
    const generator = new PMREMGenerator(gl)
    const target = generator.fromScene(new RoomEnvironment(), 0.04)
    scene.environment = target.texture
    generator.dispose()
    return () => {
      scene.environment = null
      target.dispose()
    }
  }, [gl, scene])
  useEffect(() => {
    scene.environmentIntensity = dark ? 0.07 : 0.3
  }, [scene, dark])

  // 가구 그림자는 처음 몇 프레임만 굽고, 대기 움직임이 있으면 청소기·화분에 맞춰 계속 갱신한다
  const baked = useRef(0)
  const lampRefs = useRef<(PointLight | null)[]>([])
  useEffect(() => {
    gl.shadowMap.autoUpdate = moving || !calm
    baked.current = 0
  }, [calm, gl, moving, layout])
  useFrame(({ clock }) => {
    if (!calm) {
      lampRefs.current.forEach((lamp, index) => {
        if (!lamp) return
        const base = lamp.userData.baseIntensity as number
        lamp.intensity = base * (0.94 + Math.sin(clock.elapsedTime * (0.7 + index * 0.13) + index) * 0.06)
      })
    }
    if (baked.current > 40) return
    if (baked.current % 20 === 0) gl.shadowMap.needsUpdate = true
    baked.current++
  })

  const { minZ } = layout
  const lamps: { at: [number, number, number]; day: number; night: number; reach: number }[] = [
    { at: [-4.9, 1.7, minZ + 1.2], day: 0.7, night: 3, reach: 3.4 },
    { at: [-0.2, 1.6, minZ + 1], day: 0.3, night: 2.2, reach: 4 },
    { at: [3.1, 1.75, minZ + 0.75], day: 0.4, night: 2.4, reach: 4 },
    ...[...layout.seats.values()]
      .filter((seat) => !seat.lead)
      .slice(0, 4)
      .map((seat) => ({ at: [seat.desk[0] - 0.4, 2, seat.desk[2] + 0.7] as [number, number, number], day: 0, night: 2.6, reach: 4.2 })),
  ]
  // 낮과 밤의 조명 개수를 같게 두면 테마를 바꿀 때 셰이더를 다시 만들지 않는다
  return (
    <>
      <hemisphereLight args={dark ? ["#8fa8e0", "#3a3140", 0.42] : ["#fbfaff", "#e6dcd8", 1.1]} />
      <directionalLight position={[10, 7, 7]} intensity={dark ? 0.12 : 0.72} color={dark ? "#a9bdf2" : "#fffaf5"} />
      <directionalLight
        position={[-5, 11, 2.5]}
        intensity={dark ? 0.3 : 0.7}
        color={dark ? "#7ea0ff" : "#fff4e6"}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
        shadow-radius={5}
      >
        <orthographicCamera attach="shadow-camera" args={[-9, 9, 9, -9, 0.5, 30]} />
      </directionalLight>
      {lamps.map((lamp, index) => (
        <pointLight
          key={index}
          ref={(node) => {
            lampRefs.current[index] = node
            if (node) node.userData.baseIntensity = dark ? lamp.night : lamp.day
          }}
          position={lamp.at}
          color="#ffb765"
          intensity={dark ? lamp.night : lamp.day}
          distance={lamp.reach}
          decay={1.6}
        />
      ))}
    </>
  )
}

type Props = {
  data: TopologyData
  activeModuleId: string | null
  onSelectModule: (id: string | null) => void
  /** 라벨·버튼에 키보드 포커스나 포인터가 올라간 책상 */
  focusedModuleId?: string | null
  onFocusModule?: (id: string | null) => void
  /** 화면 밖이거나 탭이 백그라운드면 false — 렌더 루프 자체를 끈다 */
  active?: boolean
  /** 크게 보기·전체 화면 안내 — 확대와 이동까지 열고, 안내 로봇을 카메라가 따라간다 */
  free?: boolean
  /** 값이 바뀌면 처음 구도로 되돌린다 */
  resetKey?: number
  /** 부르면 그 배율만큼 확대·축소한다 */
  zoomRef?: MutableRefObject<((factor: number) => void) | null>
  labels?: MutableRefObject<Map<string, HTMLElement>>
  /** 고른 로봇이 돌아앉아 건네는 말 */
  greeting?: { title: string; detail: string }
  onReady?: () => void
  /** 메뉴/하위 메뉴를 골라 안내 로봇이 문으로 걸어 나가는 중인 모듈 id */
  escortModuleId?: string | null
  /** 안내 로봇 말풍선 문구 — Canvas 밖(i18n 컨텍스트)에서 만들어 넘긴다 */
  escortSpeech?: { title: string; detail: string }
  /** 안내 로봇이 문 밖으로 완전히 사라진 뒤 호출 — 여기서 화면 전환을 시작한다 */
  onEscortExit?: () => void
}

function ReadySignal({ onReady }: { onReady: () => void }) {
  const frames = useRef(0)
  useFrame(() => {
    if (++frames.current === 3) onReady()
  })
  return null
}

export function TopologyScene({
  data,
  activeModuleId,
  onSelectModule,
  focusedModuleId = null,
  onFocusModule,
  active = true,
  free = false,
  resetKey = 0,
  zoomRef,
  labels,
  greeting,
  onReady,
  escortModuleId = null,
  escortSpeech,
  onEscortExit,
}: Props) {
  const controlsRef = useRef<OrbitControlsImpl>(null)
  const escortPositionRef = useRef<Vector3 | null>(null)
  const doorOpenRef = useRef(0)
  // 의자가 지금 향한 각도 — 돌아앉아 있던 로봇이 그 방향 그대로 일어나 안내를 시작한다
  const chairYaws = useRef(new Map<string, number>())
  const pressed = useRef<[number, number]>([0, 0])
  const documentVisible = useDocumentVisible()
  const dark = useTopologyDark()
  const [calm] = useState(prefersReducedMotion)
  const layout = useMemo(() => computeLayout(data.modules), [data.modules])

  const escortModule = escortModuleId ? data.modules.find((module) => module.id === escortModuleId) : null
  const escortSeat = escortModuleId ? layout.seats.get(escortModuleId) : null
  const escortPath = useMemo(() => (escortSeat ? buildEscortPath(escortSeat, layout) : null), [escortSeat, layout])

  const escortYaw = useMemo(
    () => (escortModuleId ? chairYaws.current.get(escortModuleId) : undefined) ?? escortSeat?.yaw ?? 0,
    [escortModuleId, escortSeat]
  )

  return (
    <Canvas
      orthographic
      flat
      shadows="soft"
      frameloop={active && documentVisible ? "always" : "never"}
      camera={{ position: HOME_DIRECTION.map((v) => v * CAMERA_DISTANCE) as [number, number, number], zoom: 60, near: 0.1, far: 80 }}
      dpr={[1, 2]}
      gl={{ antialias: true, alpha: true }}
      style={{ width: "100%", height: "100%", display: "block", cursor: focusedModuleId ? "pointer" : "grab" }}
      onPointerDown={(event) => {
        pressed.current = [event.clientX, event.clientY]
      }}
      onPointerMissed={(event) => {
        if (Math.hypot(event.clientX - pressed.current[0], event.clientY - pressed.current[1]) <= 6) onSelectModule(null)
      }}
    >
      <OrbitControls
        ref={controlsRef}
        makeDefault
        enableDamping
        dampingFactor={0.08}
        enabled={!escortModuleId}
        minPolarAngle={0.28}
        maxPolarAngle={Math.PI / 2 - 0.04}
      />
      <CameraRig
        layout={layout}
        selectedId={escortModuleId ? null : activeModuleId}
        free={free}
        resetKey={resetKey}
        calm={calm}
        controlsRef={controlsRef}
        escortRef={escortPositionRef}
        zoomRef={zoomRef}
        escorting={Boolean(escortModuleId)}
      />
      {labels ? <LabelProjector layout={layout} labels={labels} /> : null}
      {onReady ? <ReadySignal onReady={onReady} /> : null}

      <Lights dark={dark} layout={layout} moving={Boolean(escortModuleId ?? activeModuleId)} calm={calm} />
      <OfficeFloor layout={layout} />
      <OfficeRoom layout={layout} dark={dark} calm={calm} />
      {/* 메뉴를 고르면 안내 로봇이 이 문으로 나가고 화면이 전환된다 */}
      <TopologyDoor position={[-HALF_W + WALL_T / 2, 0, layout.doorZ]} openRef={doorOpenRef} dark={dark} />
      <TopologyRobotVacuum layout={layout} calm={calm} />

      {data.modules.map((module, index) => {
        const seat = layout.seats.get(module.id)
        if (!seat) return null
        return (
          <OfficeDesk
            key={module.id}
            module={module}
            seat={seat}
            index={index}
            focused={focusedModuleId === module.id}
            active={activeModuleId === module.id && !escortModuleId}
            greeting={greeting}
            chairYaws={chairYaws}
            robotHidden={escortModuleId === module.id}
            calm={calm}
            onHover={(id) => onFocusModule?.(id)}
            onSelect={() => onSelectModule(activeModuleId === module.id ? null : module.id)}
          />
        )
      })}

      {/* 안내 로봇 — 선택한 책상의 로봇이 의자에서 내려와 문까지 걸어 나간다.
          좌석 로봇은 robotHidden으로 비우고, 월드 좌표에서 따로 움직인다. */}
      {escortPath && escortSeat && escortModule && onEscortExit ? (
        <TopologyEscortRobot
          key={escortModule.id}
          path={escortPath}
          kind={escortModule.kind}
          yaw={escortYaw}
          speechTitle={escortSpeech?.title ?? ""}
          speechDetail={escortSpeech?.detail ?? ""}
          doorOpenRef={doorOpenRef}
          positionRef={escortPositionRef}
          onExit={onEscortExit}
        />
      ) : null}
    </Canvas>
  )
}
