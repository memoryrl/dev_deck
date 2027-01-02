"use client"

import { Html } from "@react-three/drei"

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
