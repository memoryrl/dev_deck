/** 홈에서 더 줄이거나 최대에서 더 키울 수 없으면 휠을 페이지 스크롤로 넘긴다. Ctrl·⌘·핀치는 항상 확대다. */
export function wheelPassesToPageScroll(
  event: Pick<WheelEvent, "deltaY" | "ctrlKey" | "metaKey">,
  canvas: HTMLCanvasElement,
  options: { free: boolean; escort: boolean }
) {
  if (options.escort) return true
  if (event.ctrlKey || event.metaKey) return false
  if (options.free) return false
  const zoom = Number(canvas.dataset.zoom)
  const base = Number(canvas.dataset.homeZoom)
  const maxZoom = Number(canvas.dataset.maxZoom)
  if (!(zoom > 0) || !(base > 0) || !(maxZoom > 0)) return false
  if (event.deltaY > 0 && zoom <= base * 1.02) return true
  if (event.deltaY < 0 && zoom >= maxZoom - 0.01) return true
  return false
}
