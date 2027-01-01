/** 3D 장면을 띄울 수 있는 브라우저인지 — 안 되면 포스터와 일반 링크로 대신한다 */
export function supportsWebGL() {
  try {
    const gl = document.createElement("canvas").getContext("webgl2")
    gl?.getExtension("WEBGL_lose_context")?.loseContext()
    return Boolean(gl)
  } catch {
    return false
  }
}
