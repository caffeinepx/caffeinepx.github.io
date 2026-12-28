import type { SVGProps } from 'react'

type IconProps = SVGProps<SVGSVGElement> & { size?: number }

// ============================================================================
// Material Design 3 (Rounded) icons — based on Google Material Symbols Rounded
// (viewBox="0 -960 960 960") for crisp inline rendering with zero CDN deps.
// ============================================================================

export function PlayIcon({ size = 24, ...props }: IconProps) {
  return (
    <svg viewBox="0 -960 960 960" width={size} height={size} fill="currentColor" aria-hidden="true" {...props}>
      <path d="M320-273v-414q0-17 12-28.5t28-11.5q5 0 10.5 1.5T381-721l326 207q9 6 13.5 15t4.5 19q0 10-4.5 19T707-446L381-239q-5 3-10.5 4.5T360-233q-16 0-28-11.5T320-273Z" />
    </svg>
  )
}

export function PauseIcon({ size = 24, ...props }: IconProps) {
  return (
    <svg viewBox="0 -960 960 960" width={size} height={size} fill="currentColor" aria-hidden="true" {...props}>
      <path d="M640-200q-33 0-56.5-23.5T560-280v-400q0-33 23.5-56.5T640-760q33 0 56.5 23.5T720-680v400q0 33-23.5 56.5T640-200Zm-320 0q-33 0-56.5-23.5T240-280v-400q0-33 23.5-56.5T320-760q33 0 56.5 23.5T400-680v400q0 33-23.5 56.5T320-200Z" />
    </svg>
  )
}

export function PrevIcon({ size = 22, ...props }: IconProps) {
  return (
    <svg viewBox="0 -960 960 960" width={size} height={size} fill="currentColor" aria-hidden="true" {...props}>
      <path d="M260-240q-17 0-28.5-11.5T220-280v-400q0-17 11.5-28.5T260-720q17 0 28.5 11.5T300-680v400q0 17-11.5 28.5T260-240Zm418-24L412-446q-9-6-13.5-15t-4.5-19q0-10 4.5-19t13.5-15l266-182q14-10 29-2t15 26v384q0 18-15 26t-29-2Z" />
    </svg>
  )
}

export function NextIcon({ size = 22, ...props }: IconProps) {
  return (
    <svg viewBox="0 -960 960 960" width={size} height={size} fill="currentColor" aria-hidden="true" {...props}>
      <path d="M700-240q-17 0-28.5-11.5T660-280v-400q0-17 11.5-28.5T700-720q17 0 28.5 11.5T740-680v400q0 17-11.5 28.5T700-240ZM282-264q-14 10-29 2t-15-26v-384q0-18 15-26t29 2l266 182q9 6 13.5 15t4.5 19q0 10-4.5 19T548-446L282-264Z" />
    </svg>
  )
}

export function VolumeHighIcon({ size = 18, ...props }: IconProps) {
  return (
    <svg viewBox="0 -960 960 960" width={size} height={size} fill="currentColor" aria-hidden="true" {...props}>
      <path d="M760-481q0-83-44-151.5T598-735q-15-7-22-21.5t-2-29.5q6-16 21.5-23t31.5 0q97 43 155 131.5T840-481q0 108-58 196.5T627-153q-16 7-31.5 0T574-176q-5-15 2-29.5t22-21.5q74-34 118-102.5T760-481ZM280-360H160q-17 0-28.5-11.5T120-400v-160q0-17 11.5-28.5T160-600h120l132-132q19-19 43.5-8.5T480-703v446q0 27-24.5 37.5T412-228L280-360Zm380-120q0 42-19 79.5T591-339q-10 6-20.5.5T560-356v-250q0-12 10.5-17.5t20.5.5q31 25 50 63t19 80Z" />
    </svg>
  )
}

export function VolumeLowIcon({ size = 18, ...props }: IconProps) {
  return (
    <svg viewBox="0 -960 960 960" width={size} height={size} fill="currentColor" aria-hidden="true" {...props}>
      <path d="M360-360H240q-17 0-28.5-11.5T200-400v-160q0-17 11.5-28.5T240-600h120l132-132q19-19 43.5-8.5T560-703v446q0 27-24.5 37.5T492-228L360-360Zm280 21v-284q31 25 50.5 62.5T710-481q0 43-19.5 80.5T640-339Z" />
    </svg>
  )
}

export function VolumeMuteIcon({ size = 18, ...props }: IconProps) {
  return (
    <svg viewBox="0 -960 960 960" width={size} height={size} fill="currentColor" aria-hidden="true" {...props}>
      <path d="m791-55-56-56q-47 36-99 61t-109 36q-16 3-28.5-7T486-49q-2-15 8-27.5t26-16.5q45-10 86.5-29.5T680-170L480-370v113q0 27-24.5 37.5T412-228L280-360H160q-17 0-28.5-11.5T120-400v-160q0-17 11.5-28.5T160-600h90L84-766q-11-11-11-28t11-28q11-11 28-11t28 11l707 707q11 11 11 28t-11 28q-11 11-28 11t-28-11ZM792-298l-58-58q13-29 19.5-61t6.5-65q0-83-44-151.5T598-735q-15-7-22-21.5t-2-29.5q6-16 21.5-23t31.5 0q97 43 155 131.5T840-482q0 49-12.5 96T792-298Zm-132-132-84-84v-92q0-12 10.5-17.5t20.5.5q31 25 50 63t19 80q0 13-3 26t-13 24ZM480-610l-75-75 7-7q19-19 43.5-8.5T480-703v93Z" />
    </svg>
  )
}

export function GamepadIcon({ size = 14, ...props }: IconProps) {
  return (
    <svg viewBox="0 -960 960 960" width={size} height={size} fill="currentColor" aria-hidden="true" {...props}>
      <path d="M189-160q-60 0-102.5-43T42-307q0-9 1-18t3-18l84-336q14-54 57-87.5t98-33.5h390q55 0 98 33.5t57 87.5l84 336q2 9 3.5 18.5T919-306q0 61-43.5 103.5T771-160q-42 0-78-22t-54-60l-28-58q-5-10-15-15t-21-5H385q-11 0-21 5t-15 15l-28 58q-18 38-54 60t-78 22Zm511-360q17 0 28.5-11.5T740-560q0-17-11.5-28.5T700-600q-17 0-28.5 11.5T660-560q0 17 11.5 28.5T700-520Zm-80-80q17 0 28.5-11.5T660-640q0-17-11.5-28.5T620-680q-17 0-28.5 11.5T580-640q0 17 11.5 28.5T620-600ZM310-480h30v-60h60v-30q0-13-8.5-21.5T370-600h-30v-60q0-13-8.5-21.5T310-690q-13 0-21.5 8.5T280-660v60h-60q-13 0-21.5 8.5T190-570q0 13 8.5 21.5T220-540h60v30q0 13 8.5 21.5T310-480Z" />
    </svg>
  )
}

export function HeartIcon({ size = 14, ...props }: IconProps) {
  return (
    <svg viewBox="0 -960 960 960" width={size} height={size} fill="currentColor" aria-hidden="true" {...props}>
      <path d="M480-147q-14 0-28.5-5T426-168l-69-63q-106-97-191.5-192.5T80-634q0-94 63-157t157-63q53 0 100 22.5t80 61.5q33-39 80-61.5T660-854q94 0 157 63t63 157q0 115-85 211T602-230l-68 62q-11 11-25.5 16t-28.5 5Z" />
    </svg>
  )
}

export function ThemeMorphIcon({ isLight, size = 22 }: { isLight: boolean; size?: number }) {
  return (
    <svg
      className={`vy-morph-svg${isLight ? ' is-light' : ''}`}
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      aria-hidden="true"
    >
      <mask id="vy-theme-moon-mask">
        <rect x="0" y="0" width="24" height="24" fill="#fff" />
        <circle className="vy-morph-cut" cx="16.5" cy="7.5" r="6" fill="#000" />
      </mask>
      <circle
        className="vy-morph-core"
        cx="12"
        cy="12"
        r="5"
        fill="currentColor"
        mask="url(#vy-theme-moon-mask)"
      />
      <g className="vy-morph-rays" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
        <line x1="12" y1="2.2" x2="12" y2="4.3" />
        <line x1="12" y1="19.7" x2="12" y2="21.8" />
        <line x1="2.2" y1="12" x2="4.3" y2="12" />
        <line x1="19.7" y1="12" x2="21.8" y2="12" />
        <line x1="5.07" y1="5.07" x2="6.56" y2="6.56" />
        <line x1="17.44" y1="17.44" x2="18.93" y2="18.93" />
        <line x1="5.07" y1="18.93" x2="6.56" y2="17.44" />
        <line x1="17.44" y1="6.56" x2="18.93" y2="5.07" />
      </g>
    </svg>
  )
}
