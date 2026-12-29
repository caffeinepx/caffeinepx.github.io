import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { flushSync } from 'react-dom'
import { AudioDeck, PurrSound } from './audio'
import CalgaryClock from './CalgaryClock'
import { extractAccentColor, getCachedAccentColor } from './color'
import { DISCORD_CONFIG, FAVORITE_GAMES, HOBBIES, MUSIC_TRACKS, PROFILE, SOCIALS } from './data'
import { useDiscordPresence, type DiscordStatus } from './discord'
import {
  GamepadIcon,
  HeartIcon,
  NextIcon,
  PauseIcon,
  PlayIcon,
  PrevIcon,
  ThemeMorphIcon,
  VolumeHighIcon,
  VolumeLowIcon,
  VolumeMuteIcon,
} from './icons'

const ARM_REST = -2
const ARM_START = 20
const ARM_END = 40
const OMEGA = Math.PI * 2 * (100 / 3 / 60) // 33⅓ rpm in rad/s
const INITIAL_VOLUME = 0.7
const SCRUB_SEC_PER_RAD = 15 / (Math.PI * 2) // 1 full 360° spin = 15s scrub

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

const formatElapsed = (startedAt: number, nowMs: number) => {
  const totalSec = Math.max(0, Math.floor((nowMs - startedAt) / 1000))
  const hours = Math.floor(totalSec / 3600)
  const mins = Math.floor((totalSec % 3600) / 60)
  const secs = totalSec % 60
  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
  }
  return `${mins}:${String(secs).padStart(2, '0')}`
}

// Always quote URLs inside CSS url(...) so filenames with spaces/parentheses load cleanly.
const cssUrl = (u: string) => `url("${u.replace(/"/g, '\\"')}")`

const STATUS_LABELS: Record<DiscordStatus, string> = {
  online: 'Online',
  idle: 'Idle',
  dnd: 'Do Not Disturb',
  offline: 'Offline',
}

let faviconTemplate: Promise<string> | null = null

function updateFavicon(hex: string, light: string, dark: string, isCancelled: () => boolean = () => false) {
  faviconTemplate ??= fetch(import.meta.env.BASE_URL + 'favicon.svg')
    .then((response) => {
      if (!response.ok) throw new Error('Favicon unavailable')
      return response.text()
    })
    .catch((error: unknown) => {
      faviconTemplate = null
      throw error
    })
  return faviconTemplate.then((template) => {
    if (isCancelled() || !/^#[0-9a-f]{6}$/i.test(hex)) return
    const style =
      '<style>#caffeine-cat{fill:' + hex + '}' +
      '@media (prefers-color-scheme: light){#caffeine-cat{fill:' + light + '}}' +
      '@media (prefers-color-scheme: dark){#caffeine-cat{fill:' + dark + '}}</style>'
    const svg = template
      .replace(/<style>[\s\S]*?<\/style>/, () => style)
      .replace(/(<path\b[^>]*?\bfill=")[^"]*(")/, (_match, before: string, after: string) => before + hex + after)
    const link = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
    const href = 'data:image/svg+xml,' + encodeURIComponent(svg)
    if (link && link.getAttribute('href') !== href) link.setAttribute('href', href)
  })
}

type PetAxis = { origin: number; dir: number; extreme: number; times: number[] }
const petAxis = (value: number): PetAxis => ({ origin: value, dir: 0, extreme: value, times: [] })

// Count deliberate directional strokes; tiny pointer jitter doesn't count as a reversal.
function trackPetAxis(axis: PetAxis, value: number, now: number): boolean {
  const threshold = 10
  axis.times = axis.times.filter((t) => now - t <= 1200)
  if (axis.dir === 0) {
    const delta = value - axis.origin
    if (Math.abs(delta) >= threshold) {
      axis.dir = Math.sign(delta)
      axis.extreme = value
      axis.times.push(now)
    }
  } else if ((value - axis.extreme) * axis.dir > 0) {
    axis.extreme = value
  } else if (Math.abs(value - axis.extreme) >= threshold) {
    axis.dir *= -1
    axis.extreme = value
    axis.times.push(now)
  }
  return axis.times.length >= 3
}

export default function App() {
  const root = useRef<HTMLElement>(null)
  const disc = useRef<HTMLDivElement>(null)
  const arm = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const deck = useRef<AudioDeck | null>(null)
  const prevVolumeRef = useRef(INITIAL_VOLUME)
  const themeBtnRef = useRef<HTMLButtonElement>(null)
  const waveTimerRef = useRef(0)

  // Default dark mode; toggle morphs & expands from the button across the viewport.
  const [theme, setTheme] = useState<'dark' | 'light'>('dark')
  const [wave, setWave] = useState<null | { x: number; y: number; r: number; to: 'dark' | 'light'; key: number }>(null)

  // Pick a random track on every fresh load; wait for "click to enter" so audio starts cleanly.
  const [entered, setEntered] = useState(false)
  const [track, setTrack] = useState(() => Math.floor(Math.random() * MUSIC_TRACKS.length))
  const [phase, setPhase] = useState<'sleeve' | 'playing' | 'paused'>('sleeve')
  const [volume, setVolume] = useState(INITIAL_VOLUME)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(() => MUSIC_TRACKS[track].length)
  const [scratching, setScratching] = useState(false)
  const [purring, setPurring] = useState(false)
  const purrState = useRef({ active: false, resume: false, timer: 0 })
  const purrSound = useRef<PurrSound | null>(null)
  const petGesture = useRef<{ x: PetAxis; y: PetAxis; leftAt: number } | null>(null)

  const presence = useDiscordPresence(DISCORD_CONFIG.userId, DISCORD_CONFIG.fallback)
  const [avatarError, setAvatarError] = useState(false)
  const [avatarLoaded, setAvatarLoaded] = useState(false)
  const [decoError, setDecoError] = useState(false)
  const [nowMs, setNowMs] = useState(() => Date.now())

  const cur = MUSIC_TRACKS[track]
  const displayName = presence.displayName || PROFILE.name
  const liveAvatar = !avatarError ? presence.avatarUrl : undefined

  useEffect(() => {
    setAvatarError(false)
    setAvatarLoaded(false)
  }, [presence.avatarUrl])

  useEffect(() => {
    setDecoError(false)
  }, [presence.avatarDecorationUrl])

  useEffect(() => {
    if (!presence.activity?.startedAt) return
    setNowMs(Date.now())
    const id = window.setInterval(() => setNowMs(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [presence.activity?.startedAt])

  useEffect(() => {
    document.title = displayName
  }, [displayName])

  // Sync theme attribute and browser chrome theme-color.
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) {
      meta.setAttribute('content', theme === 'light' ? '#eef0f4' : '#0a0c0f')
    }
  }, [theme])

  // Extract a vibrant accent color from the active track's cover art.
  useEffect(() => {
    let cancelled = false
    void extractAccentColor(cur.coverUrl, theme).then(({ hex, rgb }) => {
      if (cancelled) return
      document.documentElement.style.setProperty('--accent', hex)
      document.documentElement.style.setProperty('--accent-rgb', rgb)
      if (root.current) {
        root.current.style.setProperty('--accent', hex)
        root.current.style.setProperty('--accent-rgb', rgb)
      }
      const light = getCachedAccentColor(cur.coverUrl, 'light')?.hex ?? hex
      const dark = getCachedAccentColor(cur.coverUrl, 'dark')?.hex ?? hex
      void updateFavicon(hex, light, dark, () => cancelled).catch(() => {})
    })
    return () => {
      cancelled = true
    }
  }, [cur.coverUrl, theme])

  // Shared animation state for the 60fps frame loop.
  const s = useRef({
    phase: 'sleeve' as 'sleeve' | 'playing' | 'paused',
    track,
    speed: 0,
    target: 0,
    angle: 0,
    arm: ARM_REST,
    drag: null as null | {
      a: number
      t: number
      v: number
      scrubTime: number
      maxTime: number
      moved: boolean
      wasPlaying: boolean
      lastBumpAt: number
      hitEdge: null | 'start' | 'end'
    },
    reduced: false,
  })
  s.current.phase = phase
  s.current.track = track
  s.current.target = phase === 'playing' ? 1 : 0

  const ensureDeck = () => {
    if (deck.current) return deck.current
    try {
      const d = new AudioDeck(volume)
      d.onDuration = (sec) => {
        if (Number.isFinite(sec) && sec > 0) setDuration(sec)
      }
      d.onEnded = () => {
        const nextIdx = (s.current.track + 1) % MUSIC_TRACKS.length
        switchTrackByIndex(nextIdx, true)
      }
      deck.current = d
      return d
    } catch {
      return null
    }
  }

  const switchTrackByIndex = (nextIndex: number, autoplay: boolean) => {
    purrState.current.resume = false
    const normalized = ((nextIndex % MUSIC_TRACKS.length) + MUSIC_TRACKS.length) % MUSIC_TRACKS.length
    const nextTrack = MUSIC_TRACKS[normalized]
    s.current.track = normalized
    setTrack(normalized)
    setTime(0)
    setDuration(nextTrack.length)
    if (autoplay) {
      s.current.phase = 'playing'
      s.current.target = 1
      setPhase('playing')
    }
    const d = ensureDeck()
    d?.switchTrack(nextTrack, autoplay)
  }

  const enterSite = () => {
    if (entered) return
    purrState.current.resume = false
    setEntered(true)
    setPhase('playing')
    const d = ensureDeck()
    if (d) {
      void d.startTrack(MUSIC_TRACKS[s.current.track])
    }
  }

  useEffect(() => {
    return () => {
      window.clearTimeout(waveTimerRef.current)
      window.clearTimeout(purrState.current.timer)
      purrState.current.active = false
      purrState.current.resume = false
      purrSound.current?.dispose()
      purrSound.current = null
      deck.current?.dispose()
      deck.current = null
    }
  }, [])

  const applyThemeSync = (next: 'dark' | 'light') => {
    document.documentElement.dataset.theme = next
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) {
      meta.setAttribute('content', next === 'light' ? '#eef0f4' : '#0a0c0f')
    }
    const cached = getCachedAccentColor(cur.coverUrl, next)
    if (cached) {
      document.documentElement.style.setProperty('--accent', cached.hex)
      document.documentElement.style.setProperty('--accent-rgb', cached.rgb)
      if (root.current) {
        root.current.style.setProperty('--accent', cached.hex)
        root.current.style.setProperty('--accent-rgb', cached.rgb)
      }
    }
    setTheme(next)
  }

  const toggleTheme = () => {
    const nextTheme: 'dark' | 'light' = theme === 'dark' ? 'light' : 'dark'
    const rect = themeBtnRef.current?.getBoundingClientRect()
    const x = rect ? rect.left + rect.width / 2 : window.innerWidth - 45
    const y = rect ? rect.top + rect.height / 2 : window.innerHeight - 45
    const endRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y),
    )

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      applyThemeSync(nextTheme)
      return
    }

    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => { ready: Promise<void> }
    }

    if (typeof doc.startViewTransition === 'function') {
      const vt = doc.startViewTransition(() => {
        flushSync(() => applyThemeSync(nextTheme))
      })
      void vt.ready
        .then(() => {
          document.documentElement.animate(
            {
              clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${endRadius}px at ${x}px ${y}px)`],
            },
            {
              duration: 620,
              easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
              pseudoElement: '::view-transition-new(root)',
            },
          )
        })
        .catch(() => {
          // Ignore aborted view transitions on rapid clicks.
        })
      return
    }

    // Fallback expanding circle overlay for browsers without View Transitions API.
    window.clearTimeout(waveTimerRef.current)
    setWave({ x, y, r: endRadius, to: nextTheme, key: Date.now() })
    applyThemeSync(nextTheme)
    waveTimerRef.current = window.setTimeout(() => setWave(null), 680)
  }

  // Animation loop: platter physics, disc rotation, tonearm sweep, canvas ring.
  useEffect(() => {
    const st = s.current
    st.reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let raf = 0
    let last = performance.now()
    let shownT = -1

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick)
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const d = deck.current

      if (st.drag) {
        st.drag.v *= Math.exp(-dt * 8)
        st.speed = st.drag.v
        d?.scrubTo(st.drag.scrubTime, st.drag.v)
      } else {
        const k = st.target > st.speed ? 3.2 : 1.8
        st.speed += (st.target - st.speed) * Math.min(1, dt * k)
        if (st.target === 0 && Math.abs(st.speed) < 0.002) st.speed = 0
      }

      if (!st.drag) st.angle += st.speed * OMEGA * dt
      if (disc.current) disc.current.style.transform = `rotate(${st.angle.toFixed(4)}rad)`

      const curLen = d?.duration() || MUSIC_TRACKS[st.track].length
      const curTime = st.drag ? st.drag.scrubTime : d?.currentTime() || 0
      const progress = curLen > 0 ? Math.max(0, Math.min(1, curTime / curLen)) : 0

      const armTarget = st.phase !== 'playing' && !st.drag ? ARM_REST : ARM_START + progress * (ARM_END - ARM_START)
      st.arm += (armTarget - st.arm) * (st.reduced ? 1 : Math.min(1, dt * (st.drag ? 12 : 3.5)))
      if (arm.current) arm.current.style.transform = `rotate(${st.arm.toFixed(3)}deg)`

      // Halo and the ring of bars around the record follow the audio spectrum & cover accent.
      const c = canvas.current
      if (c && d && root.current) {
        const lvl = d.level()
        root.current.style.setProperty('--lvl', lvl.toFixed(3))
        const ctx = c.getContext('2d')!
        const w = c.clientWidth
        const h = c.clientHeight
        if (w > 0 && h > 0) {
          if (c.width !== Math.round(w * 2)) {
            c.width = Math.round(w * 2)
            c.height = Math.round(h * 2)
          }
          ctx.setTransform(2, 0, 0, 2, 0, 0)
          ctx.clearRect(0, 0, w, h)
          const bins = d.spectrum()
          const cx = w / 2
          const cy = h / 2
          const r = Math.min(w, h) * 0.405
          const n = 72
          ctx.strokeStyle = getComputedStyle(root.current).getPropertyValue('--accent').trim() || '#d4dbe6'
          ctx.lineCap = 'round'
          ctx.lineWidth = 2
          for (let i = 0; i < n; i++) {
            const v = bins[Math.floor((i < n / 2 ? i : n - i) * 0.9) + 1] / 255
            if (v < 0.04) continue
            const a = (i / n) * Math.PI * 2 - Math.PI / 2
            const len = v * r * 0.16
            ctx.globalAlpha = 0.25 + v * 0.75
            ctx.beginPath()
            ctx.moveTo(cx + Math.cos(a) * (r + 6), cy + Math.sin(a) * (r + 6))
            ctx.lineTo(cx + Math.cos(a) * (r + 6 + len), cy + Math.sin(a) * (r + 6 + len))
            ctx.stroke()
          }
          ctx.globalAlpha = 1
        }
      }

      const whole = Math.floor(curTime)
      if (whole !== shownT) {
        shownT = whole
        setTime(curTime)
      }
    }

    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])

  const playMusic = () => {
    purrState.current.resume = false
    if (!entered) {
      enterSite()
      return
    }
    const d = ensureDeck()
    if (s.current.phase === 'playing') return
    if (s.current.drag) s.current.drag.wasPlaying = true
    s.current.phase = 'playing'
    s.current.target = 1
    setPhase('playing')
    if (d) {
      if (!d.audio.getAttribute('src')) {
        void d.startTrack(MUSIC_TRACKS[s.current.track])
      } else {
        void d.play()
      }
    }
  }

  const pauseMusic = () => {
    purrState.current.resume = false
    if (!entered || s.current.phase === 'sleeve') return
    if (s.current.drag) s.current.drag.wasPlaying = false
    s.current.phase = 'paused'
    s.current.target = 0
    setPhase('paused')
    deck.current?.pause()
  }

  const togglePlay = () => {
    if (entered && s.current.phase === 'playing') pauseMusic()
    else playMusic()
  }

  const prevTrack = () => {
    if (!entered) setEntered(true)
    switchTrackByIndex(track - 1, true)
  }

  const nextTrack = () => {
    if (!entered) setEntered(true)
    switchTrackByIndex(track + 1, true)
  }

  // Keyboard shortcuts: Space = play/pause (or enter the site), arrows = previous/next track.
  // Kept in a ref so the single window listener always calls the latest handlers/state.
  const shortcutRef = useRef({ togglePlay, prevTrack, nextTrack })
  shortcutRef.current = { togglePlay, prevTrack, nextTrack }

  useEffect(() => {
    const isEditable = (el: Element | null) => {
      if (!(el instanceof HTMLElement)) return false
      if (el.isContentEditable) return true
      const tag = el.tagName
      if (tag === 'TEXTAREA' || tag === 'SELECT') return true
      // Range sliders aren't text fields, but every other <input> type is treated as editable.
      if (tag === 'INPUT') return (el as HTMLInputElement).type !== 'range'
      return false
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing) return
      const target = e.target instanceof Element ? e.target : null

      if (e.code === 'Space' || e.key === ' ') {
        // Leave Space alone inside text fields so it can type a space.
        if (isEditable(target)) return
        // Stop the page from scrolling, and stop a focused <button>/<a> from being
        // activated by Space (e.g. the theme toggle or a deck button), so Space only
        // ever toggles playback.
        e.preventDefault()
        if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) return
        shortcutRef.current.togglePlay()
        return
      }

      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
        // Let the volume slider (and any text field) keep its own arrow-key behavior.
        if (target instanceof HTMLInputElement || isEditable(target)) return
        e.preventDefault()
        if (e.key === 'ArrowLeft') shortcutRef.current.prevTrack()
        else shortcutRef.current.nextTrack()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  // Expose playback and track information to the browser and operating system.
  const mediaControls = useRef({ playMusic, pauseMusic, prevTrack, nextTrack })
  mediaControls.current = { playMusic, pauseMusic, prevTrack, nextTrack }

  useEffect(() => {
    if (!('mediaSession' in navigator) || !entered) return
    try {
      if (typeof MediaMetadata !== 'undefined') {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: cur.title,
          artist: cur.artist,
          album: PROFILE.deckModel,
          artwork: [{ src: new URL(cur.coverUrl, window.location.href).href, type: 'image/jpeg' }],
        })
      }
    } catch {
      // Ignore unsupported metadata.
    }
  }, [entered, cur])

  useEffect(() => {
    if (!('mediaSession' in navigator) || !entered) return
    const session = navigator.mediaSession
    const d = deck.current

    const syncPosition = () => {
      if (!d || typeof session.setPositionState !== 'function') return
      try {
        const dur = d.duration()
        if (!Number.isFinite(dur) || dur <= 0) {
          session.setPositionState()
          return
        }
        const pos = d.currentTime()
        const rate = d.audio.playbackRate
        session.setPositionState({
          duration: dur,
          playbackRate: Number.isFinite(rate) && rate !== 0 ? rate : 1,
          position: Math.max(0, Math.min(dur, Number.isFinite(pos) ? pos : 0)),
        })
      } catch {
        // Metadata may not be ready yet.
      }
    }

    const handlers: Partial<Record<MediaSessionAction, MediaSessionActionHandler>> = {
      play: () => mediaControls.current.playMusic(),
      pause: () => mediaControls.current.pauseMusic(),
      previoustrack: () => mediaControls.current.prevTrack(),
      nexttrack: () => mediaControls.current.nextTrack(),
      seekto: (details) => {
        if (details.seekTime === undefined || !Number.isFinite(details.seekTime)) return
        const result = deck.current?.seek(details.seekTime)
        if (result !== null && result !== undefined) setTime(result)
        syncPosition()
      },
    }
    const actions = Object.keys(handlers) as MediaSessionAction[]
    for (const action of actions) {
      try {
        session.setActionHandler(action, handlers[action] ?? null)
      } catch {
        // Some browsers don't support every media action.
      }
    }

    const events = ['loadedmetadata', 'durationchange', 'play', 'playing', 'pause', 'seeked', 'timeupdate', 'ratechange', 'emptied']
    for (const event of events) d?.audio.addEventListener(event, syncPosition)
    syncPosition()

    return () => {
      for (const event of events) d?.audio.removeEventListener(event, syncPosition)
      for (const action of actions) {
        try {
          session.setActionHandler(action, null)
        } catch {
          // Ignore unsupported actions during cleanup.
        }
      }
      try {
        session.metadata = null
        session.playbackState = 'none'
        session.setPositionState?.()
      } catch {
        // Ignore unsupported Media Session cleanup.
      }
    }
  }, [entered])

  useEffect(() => {
    if (!('mediaSession' in navigator) || !entered) return
    try {
      navigator.mediaSession.playbackState = phase === 'sleeve' ? 'none' : phase
    } catch {
      // Media Session is optional in some browsers.
    }
    const d = deck.current
    if (!d) return
    try {
      const dur = d.duration()
      const pos = d.currentTime()
      const rate = d.audio.playbackRate
      if (Number.isFinite(dur) && dur > 0 && Number.isFinite(pos)) {
        navigator.mediaSession.setPositionState?.({
          duration: dur,
          playbackRate: Number.isFinite(rate) && rate !== 0 ? rate : 1,
          position: Math.max(0, Math.min(dur, Number.isFinite(pos) ? pos : 0)),
        })
      }
    } catch {
      // Ignore position updates while a new track is loading.
    }
  }, [entered, track, phase, time, duration])

  const handleVolumeChange = (nextVol: number) => {
    const v = Math.max(0, Math.min(1, nextVol))
    setVolume(v)
    if (v > 0) prevVolumeRef.current = v
    deck.current?.setVolume(v)
    purrSound.current?.setVolume(v)
  }

  const toggleMute = () => {
    if (volume > 0) {
      prevVolumeRef.current = volume
      handleVolumeChange(0)
    } else {
      handleVolumeChange(prevVolumeRef.current > 0 ? prevVolumeRef.current : INITIAL_VOLUME)
    }
  }

  const angleAt = (e: PointerEvent) => {
    const r = disc.current!.getBoundingClientRect()
    return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2))
  }
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (phase === 'sleeve' || e.button !== 0) return
    const d = deck.current
    const curTime = d?.currentTime() ?? time
    const dur = d?.duration() || duration || MUSIC_TRACKS[track].length
    const maxTime = Math.max(0, dur - 0.15)
    s.current.drag = {
      a: angleAt(e),
      t: performance.now(),
      v: 0,
      scrubTime: Math.max(0, Math.min(maxTime, curTime)),
      maxTime,
      moved: false,
      wasPlaying: phase === 'playing',
      lastBumpAt: 0,
      hitEdge: null,
    }
    d?.beginScrub()
    e.currentTarget.setPointerCapture(e.pointerId)
    setScratching(true)
  }
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const dr = s.current.drag
    if (!dr) return
    const a = angleAt(e)
    let da = a - dr.a
    if (da > Math.PI) da -= Math.PI * 2
    if (da < -Math.PI) da += Math.PI * 2
    const now = performance.now()
    const dt = Math.max(0.008, (now - dr.t) / 1000)

    if (Math.abs(da) > 0.002) {
      dr.moved = true
    }

    const rawNext = dr.scrubTime + da * SCRUB_SEC_PER_RAD
    const hittingStart = rawNext <= 0 && da < 0
    const hittingEnd = rawNext >= dr.maxTime && da > 0

    if (hittingStart || hittingEnd) {
      const edge: 'start' | 'end' = hittingStart ? 'start' : 'end'
      dr.scrubTime = hittingStart ? 0 : dr.maxTime
      dr.v = 0
      deck.current?.scrubTo(dr.scrubTime, 0)
      if (dr.hitEdge !== edge || (Math.abs(da) > 0.03 && now - dr.lastBumpAt > 350)) {
        dr.hitEdge = edge
        dr.lastBumpAt = now
        deck.current?.playEdgeBump(edge)
      }
    } else {
      dr.hitEdge = null
      dr.scrubTime = Math.max(0, Math.min(dr.maxTime, rawNext))
      s.current.angle += da
      dr.v = Math.max(-4, Math.min(4, da / dt / OMEGA))
      deck.current?.scrubTo(dr.scrubTime, dr.v)
    }

    dr.a = a
    dr.t = now
  }
  const onUp = () => {
    const dr = s.current.drag
    s.current.drag = null
    setScratching(false)
    if (dr) {
      const holdForPurr = purrState.current.active && purrState.current.resume
      deck.current?.endScrub(dr.scrubTime, holdForPurr ? false : dr.wasPlaying, dr.moved)
      setTime(dr.scrubTime)
    }
  }

  const startPurr = () => {
    const pet = purrState.current
    if (pet.active || s.current.drag) return
    pet.active = true
    pet.resume = s.current.phase === 'playing' && deck.current !== null
    setPurring(true)

    if (pet.resume && deck.current) {
      s.current.phase = 'paused'
      s.current.target = 0
      setPhase('paused')
      deck.current.pauseForPurr()
    }

    if (!purrSound.current) purrSound.current = new PurrSound(volume)
    purrSound.current.setVolume(volume)
    purrSound.current.play(deck.current)

    pet.timer = window.setTimeout(() => {
      pet.timer = 0
      pet.active = false
      petGesture.current = null
      setPurring(false)
      if (pet.resume) {
        pet.resume = false
        if (s.current.drag) {
          // Let the current scrub gesture resume playback when the visitor releases it.
          s.current.drag.wasPlaying = true
        } else if (deck.current && s.current.phase === 'paused') {
          s.current.phase = 'playing'
          s.current.target = 1
          setPhase('playing')
          void deck.current.play()
        }
      }
    }, 1800)
  }

  const resetPetPosition = (e: PointerEvent<HTMLDivElement>) => {
    const now = performance.now()
    const previous = petGesture.current
    const next = { x: petAxis(e.clientX), y: petAxis(e.clientY), leftAt: 0 }
    // Allow a quick back-and-forth stroke to cross the edge of the picture.
    if (previous && previous.leftAt && now - previous.leftAt < 400) {
      next.x.times = previous.x.times.filter((t) => now - t <= 1200)
      next.y.times = previous.y.times.filter((t) => now - t <= 1200)
      next.x.dir = previous.x.dir
      next.y.dir = previous.y.dir
    }
    petGesture.current = next
  }

  const onPetMove = (e: PointerEvent<HTMLDivElement>) => {
    if (purrState.current.active || e.pointerType === 'touch') return
    if (!petGesture.current || petGesture.current.leftAt) {
      resetPetPosition(e)
      return
    }
    const now = performance.now()
    const gesture = petGesture.current
    const x = trackPetAxis(gesture.x, e.clientX, now)
    const y = trackPetAxis(gesture.y, e.clientY, now)
    if (x || y) {
      petGesture.current = null
      startPurr()
    }
  }

  const onPetLeave = () => {
    if (petGesture.current) petGesture.current.leftAt = performance.now()
  }

  const VolumeIcon = volume === 0 ? VolumeMuteIcon : volume < 0.5 ? VolumeLowIcon : VolumeHighIcon
  const statusLabel = STATUS_LABELS[presence.status]
  const hasCustomStatus = Boolean(presence.customStatus || presence.customEmoji || presence.customEmojiUrl)

  return (
    <main
      ref={root}
      className={`vy is-${phase}${scratching ? ' is-scratching' : ''}${theme === 'light' ? ' is-light' : ''}`}
    >
      <div className="vy-bg" aria-hidden="true" style={{ backgroundImage: cssUrl(cur.coverUrl) }} />

      {/* Click-to-enter overlay to unlock clean browser autoplay */}
      <button
        type="button"
        className={`vy-enter${entered ? ' is-gone' : ''}`}
        onClick={enterSite}
        aria-hidden={entered}
        tabIndex={entered ? -1 : 0}
      >
        <span className="vy-enter-text">click to enter</span>
      </button>

      {/* Left 35%: Profile, Discord indicator/custom status/RPC, bio, socials, game & hobbies */}
      <section className="vy-left" aria-label="Profile, favorite game, and hobbies">
        <div className="vy-profile-card">
          <div
            className={'vy-pfp-ring' + (purring ? ' is-purring' : '')}
            onPointerEnter={(e) => {
              if (!purrState.current.active && e.pointerType !== 'touch') resetPetPosition(e)
            }}
            onPointerMove={onPetMove}
            onPointerLeave={onPetLeave}
          >
            {(!liveAvatar || !avatarLoaded) && (
              <span className="vy-pfp-skeleton" aria-hidden="true" />
            )}
            {liveAvatar && (
              <img
                className={`vy-pfp-img${avatarLoaded ? ' is-loaded' : ''}`}
                src={liveAvatar}
                alt={`${displayName} profile picture`}
                onLoad={() => setAvatarLoaded(true)}
                onError={() => setAvatarError(true)}
              />
            )}
            {presence.avatarDecorationUrl && !decoError && (
              <img
                className="vy-pfp-deco"
                src={presence.avatarDecorationUrl}
                alt=""
                aria-hidden="true"
                onError={() => setDecoError(true)}
              />
            )}
            <span
              className={`vy-discord-dot is-${presence.status}`}
              title={`Discord: ${statusLabel}${presence.isLive ? ' (live)' : ''}`}
              aria-label={`Discord status: ${statusLabel}`}
            />
          </div>

          <h1 className="vy-title">{displayName}</h1>
          <CalgaryClock />

          {hasCustomStatus && (
            <div className="vy-status-row">
              {presence.customEmojiUrl ? (
                <img className="vy-custom-emoji" src={presence.customEmojiUrl} alt="" aria-hidden="true" />
              ) : presence.customEmoji ? (
                <span aria-hidden="true">{presence.customEmoji}</span>
              ) : null}
              {presence.customStatus && <span className="vy-status-text">{presence.customStatus}</span>}
            </div>
          )}

          {presence.activity && (
            <div className="vy-rpc" aria-label="Discord activity">
              {presence.activity.imageUrl && (
                <div className="vy-rpc-art-wrap">
                  <img
                    className="vy-rpc-art"
                    src={presence.activity.imageUrl}
                    alt=""
                    title={presence.activity.largeText}
                    aria-hidden="true"
                  />
                  {presence.activity.smallImageUrl && (
                    <img
                      className="vy-rpc-small"
                      src={presence.activity.smallImageUrl}
                      alt=""
                      title={presence.activity.smallText}
                      aria-hidden="true"
                    />
                  )}
                </div>
              )}
              <div className="vy-rpc-body">
                <span className="vy-rpc-top">
                  {presence.activity.label} <b>{presence.activity.name}</b>
                </span>
                {presence.activity.details && (
                  <span className="vy-rpc-line">{presence.activity.details}</span>
                )}
                {presence.activity.state && (
                  <span className="vy-rpc-line is-muted">{presence.activity.state}</span>
                )}
                {presence.activity.startedAt && (
                  <span className="vy-rpc-timer">
                    <GamepadIcon size={12} />
                    <span>{formatElapsed(presence.activity.startedAt, nowMs)}</span>
                  </span>
                )}
                {presence.activity.buttons && presence.activity.buttons.length > 0 && (
                  <div className="vy-rpc-buttons">
                    {presence.activity.buttons.map((btn) => (
                      <a
                        key={`${btn.label}-${btn.url}`}
                        href={btn.url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {btn.label}
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          <p className="vy-bio">{PROFILE.bio}</p>

          <nav className="vy-socials" aria-label="Social links">
            {SOCIALS.map((social) => (
              <a
                key={social.id}
                className="vy-social-btn"
                href={social.href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={social.label}
                title={social.label}
              >
                <img
                  className="vy-social-icon"
                  src={theme === 'dark' && social.darkIconUrl ? social.darkIconUrl : social.iconUrl}
                  alt=""
                  aria-hidden="true"
                />
              </a>
            ))}
          </nav>
        </div>

        <div className="vy-lists">
          <div className="vy-games-wrap">
            <p className="vy-list-label">
              <GamepadIcon size={14} />
              <span>Favorite video game</span>
            </p>
            <ol className="vy-games" aria-label="Favorite video game">
              {FAVORITE_GAMES.map((game, i) => (
                <li key={`${game}-${i}`} style={{ '--n': i } as CSSProperties}>
                  <span className="vy-gn">{String(i + 1).padStart(2, '0')}</span>
                  <span className="vy-gt">{game}</span>
                </li>
              ))}
            </ol>
          </div>

          <div className="vy-games-wrap">
            <p className="vy-list-label">
              <HeartIcon size={14} />
              <span>Hobbies</span>
            </p>
            <ol className="vy-games" aria-label="Hobbies">
              {HOBBIES.map((hobby, i) => (
                <li key={`${hobby}-${i}`} style={{ '--n': i } as CSSProperties}>
                  <span className="vy-gn">{String(i + 1).padStart(2, '0')}</span>
                  <span className="vy-gt">{hobby}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* Right 65%: Interactive vinyl turntable */}
      <div className="vy-stage">
        <div className="vy-deck">
          <div className="vy-halo" aria-hidden="true" />
          <div className="vy-plinth" aria-hidden="true">
            <span className="vy-brand">{PROFILE.deckModel}</span>
            <span className="vy-led" />
          </div>
          <div className="vy-platter" aria-hidden="true">
            <span />
          </div>
          <canvas ref={canvas} className="vy-viz" aria-hidden="true" />
          <div
            className="vy-record"
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
            role="img"
            aria-label={`${cur.title} by ${cur.artist} on vinyl${phase !== 'sleeve' ? ', drag it to scratch' : ''}`}
          >
            <div ref={disc} className="vy-disc">
              <div className="vy-label" style={{ backgroundImage: cssUrl(cur.coverUrl) }}>
                <svg viewBox="0 0 100 100" aria-hidden="true">
                  <defs>
                    <path id="vy-ring" d="M50 50 m-38 0 a38 38 0 1 1 76 0 a38 38 0 1 1 -76 0" />
                  </defs>
                  <text>
                    <textPath href="#vy-ring">
                      {`${cur.title.toUpperCase()} · ${cur.artist.toUpperCase()} · SIDE A ·`}
                    </textPath>
                  </text>
                </svg>
              </div>
            </div>
            <div className="vy-sheen" />
          </div>
          <span className="vy-spindle" aria-hidden="true" />
          <div className="vy-sleeve" style={{ backgroundImage: cssUrl(cur.coverUrl) }} aria-hidden="true">
            <span>
              {cur.artist}
              <br />
              <b>{cur.title}</b>
            </span>
          </div>
          <div ref={arm} className="vy-arm" aria-hidden="true">
            <span className="vy-arm-rod" />
            <span className="vy-arm-head" />
          </div>
          <span className="vy-arm-base" aria-hidden="true" />

          <div className="vy-controls">
            <button
              type="button"
              className="vy-start"
              onClick={togglePlay}
              aria-label={phase === 'playing' ? 'Pause' : 'Play'}
              aria-pressed={phase === 'playing'}
              title={phase === 'playing' ? 'Pause' : 'Play'}
            >
              {phase === 'playing' ? <PauseIcon size={24} /> : <PlayIcon size={24} />}
            </button>
            <div className="vy-nav-btns" role="group" aria-label="Track navigation">
              <button
                type="button"
                className="vy-nav-btn"
                onClick={prevTrack}
                aria-label="Previous track"
                title="Previous track"
              >
                <PrevIcon size={20} />
              </button>
              <button
                type="button"
                className="vy-nav-btn"
                onClick={nextTrack}
                aria-label="Next track"
                title="Next track"
              >
                <NextIcon size={20} />
              </button>
            </div>
          </div>

          <div className="vy-vol">
            <div className="vy-vol-head">
              <button
                type="button"
                className="vy-vol-btn"
                onClick={toggleMute}
                aria-label={volume === 0 ? 'Unmute' : 'Mute'}
                title={volume === 0 ? 'Unmute' : 'Mute'}
              >
                <VolumeIcon size={16} />
              </button>
              <span>Vol {Math.round(volume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={volume}
              aria-label="Volume"
              onChange={(e) => handleVolumeChange(Number(e.target.value))}
            />
          </div>
        </div>

        <p className="vy-now" aria-live="polite">
          {phase === 'sleeve'
            ? 'Click to enter & spin the record'
            : `${String(track + 1).padStart(2, '0')} — ${cur.title} · ${cur.artist} · ${mmss(time)} / ${mmss(duration)}`}
        </p>
      </div>

      {wave && (
        <span
          key={wave.key}
          className={`vy-theme-wave is-${wave.to}`}
          aria-hidden="true"
          style={
            {
              '--wave-x': `${wave.x}px`,
              '--wave-y': `${wave.y}px`,
              '--wave-size': `${wave.r * 2}px`,
            } as CSSProperties
          }
        />
      )}

      {/* Bottom-right: Dark / Light theme toggle */}
      <footer className="vy-bottom">
        <button
          ref={themeBtnRef}
          type="button"
          className={`vy-theme-btn${theme === 'light' ? ' is-light' : ''}`}
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          aria-pressed={theme === 'light'}
          title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
        >
          <ThemeMorphIcon isLight={theme === 'light'} size={22} />
        </button>
      </footer>
    </main>
  )
}
