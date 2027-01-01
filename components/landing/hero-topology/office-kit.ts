import {
  BufferAttribute,
  BufferGeometry,
  CapsuleGeometry,
  Color,
  CylinderGeometry,
  Euler,
  Matrix4,
  Quaternion,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from "three"
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js"
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js"

// 가구·소품을 코드로 조립하는 작은 도구. 조각마다 색을 정점에 굽고 재질별로 한 덩어리로 합쳐서,
// 책·잎사귀까지 수백 조각이어도 드로우콜은 재질 수(최대 3)만큼만 나간다.

export type Finish = "matte" | "gloss" | "glow"
export type KitGeometry = Partial<Record<Finish, BufferGeometry>>
type P3 = [number, number, number]
type Opts = { r?: number; rot?: P3; f?: Finish }

const ONE = new Vector3(1, 1, 1)

/** 가운데 잎맥이 살짝 솟고 끝이 처지는 잎. 뿌리가 원점, 바깥(+Z)으로 뻗는다. 양면을 모두 만든다 */
function leafGeometry(length: number, width: number, droop: number) {
  const steps = 6
  const rows: P3[][] = []
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const half = (width / 2) * Math.sin(Math.PI * Math.min(1, 0.06 + t * 0.94)) ** 0.75
    const y = -droop * t * t
    const z = length * t * (1 - 0.12 * droop * t)
    rows.push([
      [-half, y + half * 0.3, z],
      [0, y, z],
      [half, y + half * 0.3, z],
    ])
  }
  const points = rows.flat()
  // 앞뒤 면이 정점을 나눠 쓰면 법선이 상쇄되므로 뒷면은 정점을 따로 둔다
  const back = points.length
  const index: number[] = []
  for (let i = 0; i < steps; i++) {
    for (let j = 0; j < 2; j++) {
      const a = i * 3 + j
      for (const [p, q, r] of [[a, a + 3, a + 1], [a + 1, a + 3, a + 4]]) index.push(p, q, r, back + p, back + r, back + q)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute("position", new BufferAttribute(new Float32Array([...points, ...points].flat()), 3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return geometry
}

export class Kit {
  private parts: Record<Finish, BufferGeometry[]> = { matte: [], gloss: [], glow: [] }
  private matrix = new Matrix4()

  /** fn 안에서 놓는 조각을 모두 이 위치·방향 기준으로 옮긴다 */
  at(position: P3, rotationY: number, fn: () => void, scale = 1) {
    const previous = this.matrix
    this.matrix = previous
      .clone()
      .multiply(
        new Matrix4().compose(
          new Vector3(...position),
          new Quaternion().setFromEuler(new Euler(0, rotationY, 0)),
          new Vector3(scale, scale, scale)
        )
      )
    fn()
    this.matrix = previous
  }

  add(source: BufferGeometry, color: string, position: P3, { rot = [0, 0, 0], f = "matte" }: Opts = {}, scale: P3 | null = null) {
    const geometry = source.index ? source.toNonIndexed() : source
    geometry.deleteAttribute("uv")
    geometry.applyMatrix4(
      new Matrix4().compose(
        new Vector3(...position),
        new Quaternion().setFromEuler(new Euler(...rot)),
        scale ? new Vector3(...scale) : ONE
      )
    )
    geometry.applyMatrix4(this.matrix)
    const tint = new Color(color)
    const count = geometry.getAttribute("position").count
    const colors = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) tint.toArray(colors, i * 3)
    geometry.setAttribute("color", new BufferAttribute(colors, 3))
    geometry.clearGroups()
    this.parts[f].push(geometry)
  }

  box(size: P3, position: P3, color: string, opts: Opts = {}) {
    const radius = Math.min(opts.r ?? 0.02, Math.min(...size) * 0.49)
    this.add(new RoundedBoxGeometry(...size, 2, radius), color, position, opts)
  }

  cyl(top: number, bottom: number, height: number, position: P3, color: string, opts: Opts = {}) {
    this.add(new CylinderGeometry(top, bottom, height, 28), color, position, opts)
  }

  ball(radii: P3, position: P3, color: string, opts: Opts = {}) {
    this.add(new SphereGeometry(1, 28, 20), color, position, opts, radii)
  }

  capsule(radius: number, length: number, position: P3, color: string, opts: Opts = {}) {
    this.add(new CapsuleGeometry(radius, length, 6, 16), color, position, opts)
  }

  ring(radius: number, tube: number, position: P3, color: string, opts: Opts & { arc?: number } = {}) {
    this.add(new TorusGeometry(radius, tube, 10, 36, opts.arc ?? Math.PI * 2), color, position, opts)
  }

  /** yaw 방향으로 뻗는 잎. tilt가 클수록 위로 선다 */
  leaf(length: number, width: number, position: P3, yaw: number, tilt: number, droop: number, color: string) {
    const geometry = leafGeometry(length, width, droop)
    geometry.applyMatrix4(new Matrix4().makeRotationX(-tilt))
    this.add(geometry, color, position, { rot: [0, yaw, 0], f: "gloss" })
  }

  build(): KitGeometry {
    const result: KitGeometry = {}
    for (const finish of Object.keys(this.parts) as Finish[]) {
      const list = this.parts[finish]
      if (list.length === 0) continue
      const merged = mergeGeometries(list)
      if (merged) result[finish] = merged
      list.forEach((geometry) => geometry.dispose())
    }
    return result
  }
}

export function buildKit(fn: (kit: Kit) => void): KitGeometry {
  const kit = new Kit()
  fn(kit)
  return kit.build()
}

// 매번 같은 책장·잎이 나오도록 시드 고정 난수(mulberry32)
export function seededRandom(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
