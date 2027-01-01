"use client"

import { useSyncExternalStore } from "react"

// r3f <Canvas> 안쪽은 별도 리콘실러라 next-themes의 React 컨텍스트가 넘어오지 않는다.
// 그래서 <html class="dark">를 직접 구독하는 외부 스토어로 다크 여부를 읽는다.
const listeners = new Set<() => void>()
let observer: MutationObserver | null = null

function subscribe(listener: () => void) {
  listeners.add(listener)
  if (!observer && typeof document !== "undefined") {
    observer = new MutationObserver(() => listeners.forEach((notify) => notify()))
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] })
  }
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) {
      observer?.disconnect()
      observer = null
    }
  }
}

const getSnapshot = () => document.documentElement.classList.contains("dark")
const getServerSnapshot = () => false

export function useTopologyDark() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}

/** 시상대 씬(게임 TOP 10)이 사무실과 같은 계열의 바닥·배경을 쓰게 하는 색 */
export const TOPOLOGY_PALETTE = {
  light: { floorBase: "#cf995f", floorTop: "#eadcd0", wall: "#d7e6ea", wallOpacity: 0.24, background: "#f4f7fa" },
  dark: { floorBase: "#5b4433", floorTop: "#2b3148", wall: "#6f8894", wallOpacity: 0.2, background: "#0d1626" },
} as const
