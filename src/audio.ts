// Real HTML5 <audio> + WebAudio turntable deck.
// Keeps playback clean (playbackRate = 1, open low-pass filter, zero crackle
// hiss) during normal play/pause/track switching with smooth GainNode fades and
// crossfades so the first second never clips or distorts. Supports clockwise and
// counter-clockwise vinyl scrubbing with subtle scratch noise and a tactile
// bump sound when hitting the start or end of a track.

import purrUrl from './assets/purr.mp3'

export type MusicTrack = {
  id: string
  title: string
  artist: string
  audioUrl: string
  coverUrl: string
  length: number // fallback duration in seconds before metadata loads
}

type PitchableAudio = HTMLAudioElement & {
  preservesPitch?: boolean
  webkitPreservesPitch?: boolean
  mozPreservesPitch?: boolean
}

export class AudioDeck {
  readonly ctx: AudioContext
  readonly analyser: AnalyserNode
  readonly audio: PitchableAudio

  private musicGain: GainNode
  private masterGain: GainNode
  private tone: BiquadFilterNode
  private noise: AudioBuffer
  private scratchGain: GainNode
  private scratchFilter: BiquadFilterNode
  private bins: Uint8Array<ArrayBuffer>
  private fadeTimer = 0
  private pendingSwitch: MusicTrack | null = null
  private cancelPendingSeek: (() => void) | null = null
  private wantPlaying = false
  private scrubbing = false
  private lastSeekAt = 0

  onEnded: () => void = () => {}
  onDuration: (seconds: number) => void = () => {}

  constructor(initialVolume = 0.7) {
    const ctx = (this.ctx = new AudioContext())
    void preloadPurr(ctx).catch(() => {})
    const audio = (this.audio = new Audio() as PitchableAudio)
    audio.crossOrigin = 'anonymous'
    audio.preload = 'auto'
    if ('preservesPitch' in audio) audio.preservesPitch = false
    if ('webkitPreservesPitch' in audio) audio.webkitPreservesPitch = false
    if ('mozPreservesPitch' in audio) audio.mozPreservesPitch = false

    audio.addEventListener('ended', () => {
      if (this.wantPlaying && !this.scrubbing) this.onEnded()
    })
    audio.addEventListener('loadedmetadata', () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        this.onDuration(audio.duration)
      }
    })

    const source = ctx.createMediaElementSource(audio)

    this.tone = ctx.createBiquadFilter()
    this.tone.type = 'lowpass'
    this.tone.frequency.value = 20000

    this.musicGain = ctx.createGain()
    this.musicGain.gain.value = 0.0001

    this.masterGain = ctx.createGain()
    this.masterGain.gain.value = Math.max(0, Math.min(1, initialVolume))

    this.analyser = ctx.createAnalyser()
    this.analyser.fftSize = 256
    this.analyser.smoothingTimeConstant = 0.78
    this.bins = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount))

    source.connect(this.tone).connect(this.musicGain).connect(this.masterGain)
    this.masterGain.connect(this.analyser).connect(ctx.destination)

    // Noise buffer used solely for vinyl scratch feedback & edge-stop detent click.
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const d = this.noise.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1

    const scratchSrc = ctx.createBufferSource()
    scratchSrc.buffer = this.noise
    scratchSrc.loop = true
    this.scratchFilter = ctx.createBiquadFilter()
    this.scratchFilter.type = 'bandpass'
    this.scratchFilter.Q.value = 4
    this.scratchGain = ctx.createGain()
    this.scratchGain.gain.value = 0
    scratchSrc.connect(this.scratchFilter).connect(this.scratchGain).connect(this.masterGain)
    scratchSrc.start()
  }

  private clearFadeTimer() {
    this.pendingSwitch = null
    if (this.fadeTimer) {
      window.clearTimeout(this.fadeTimer)
      this.fadeTimer = 0
    }
  }

  private rampMusicGain(target: number, duration: number, startFrom?: number) {
    const now = this.ctx.currentTime
    const gain = this.musicGain.gain
    gain.cancelScheduledValues(now)
    const current = startFrom !== undefined ? startFrom : Math.max(0.0001, gain.value)
    gain.setValueAtTime(current, now)
    gain.linearRampToValueAtTime(Math.max(0.0001, target), now + duration)
  }

  /** Synchronously load & start a track inside a user gesture with a clean fade-in. */
  startTrack(track: MusicTrack): Promise<boolean> {
    this.clearFadeTimer()
    this.cancelPendingSeek?.()
    this.scrubbing = false
    this.wantPlaying = true
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume()
    }
    this.audio.playbackRate = 1
    this.tone.frequency.setValueAtTime(20000, this.ctx.currentTime)
    this.audio.src = track.audioUrl
    this.audio.currentTime = 0
    this.rampMusicGain(1, 0.32, 0.0001)

    const p = this.audio.play()
    if (!p) return Promise.resolve(true)
    return p.then(() => true).catch(() => false)
  }

  /** Switch tracks with a smooth fade-out -> swap -> fade-in transition. */
  switchTrack(track: MusicTrack, autoplay: boolean) {
    this.clearFadeTimer()
    this.cancelPendingSeek?.()
    this.scrubbing = false
    this.wantPlaying = autoplay

    const swapAndPlay = () => {
      this.audio.playbackRate = 1
      this.tone.frequency.setValueAtTime(20000, this.ctx.currentTime)
      this.audio.src = track.audioUrl
      this.audio.currentTime = 0
      if (!autoplay) {
        this.audio.pause()
        this.musicGain.gain.cancelScheduledValues(this.ctx.currentTime)
        this.musicGain.gain.setValueAtTime(0.0001, this.ctx.currentTime)
        return
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume()
      }
      this.rampMusicGain(1, 0.3, 0.0001)
      void this.audio.play().catch(() => {})
    }

    if (!this.audio.paused && this.audio.currentSrc) {
      this.rampMusicGain(0.0001, 0.16)
      this.fadeTimer = window.setTimeout(() => {
        this.fadeTimer = 0
        this.pendingSwitch = null
        swapAndPlay()
      }, 170)
      this.pendingSwitch = track
    } else {
      swapAndPlay()
    }
  }

  /** Resume playback synchronously inside a user gesture with a smooth fade-in. */
  play(): Promise<boolean> {
    this.clearFadeTimer()
    this.scrubbing = false
    this.wantPlaying = true
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume()
    }
    this.audio.playbackRate = 1
    this.tone.frequency.setValueAtTime(20000, this.ctx.currentTime)
    this.rampMusicGain(1, 0.32, this.audio.paused ? 0.0001 : undefined)

    const p = this.audio.play()
    if (!p) return Promise.resolve(true)
    return p.then(() => true).catch(() => false)
  }

  /** Fade out smoothly and pause once silent to avoid clicks or distortion. */
  pause() {
    this.clearFadeTimer()
    this.scrubbing = false
    this.wantPlaying = false
    this.rampMusicGain(0.0001, 0.26)
    this.fadeTimer = window.setTimeout(() => {
      this.fadeTimer = 0
      if (!this.wantPlaying && !this.scrubbing) {
        this.audio.pause()
      }
    }, 280)
  }

  /** Pause for petting without losing a track change that is still fading out. */
  pauseForPurr() {
    this.flushPendingSwitch()
    if (this.audio.paused) {
      this.clearFadeTimer()
      this.wantPlaying = false
      this.scrubbing = false
      return
    }
    this.pause()
  }

  /** Load a pending track without changing whether playback was requested. */
  private flushPendingSwitch() {
    const pending = this.pendingSwitch
    if (!pending) return
    const playing = this.wantPlaying
    this.clearFadeTimer()
    this.audio.pause()
    this.switchTrack(pending, playing)
  }

  seek(seconds: number): number | null {
    if (!Number.isFinite(seconds) || this.scrubbing) return null
    this.flushPendingSwitch()
    if (!this.audio.getAttribute('src')) return null
    this.cancelPendingSeek?.()

    const apply = () => {
      const dur = this.duration()
      if (dur <= 0) return null
      try {
        const clamped = Math.max(0, Math.min(dur, seconds))
        this.audio.currentTime = clamped
        return clamped
      } catch {
        return null
      }
    }
    if (this.duration() > 0) return apply()

    const onLoaded = () => {
      cleanup()
      apply()
    }
    const cleanup = () => {
      this.audio.removeEventListener('loadedmetadata', onLoaded)
      this.cancelPendingSeek = null
    }
    this.cancelPendingSeek = cleanup
    this.audio.addEventListener('loadedmetadata', onLoaded)
    return null
  }

  /** Begin a vinyl scrub gesture: smoothly duck & pause audio to prevent seek stutter. */
  beginScrub() {
    this.clearFadeTimer()
    this.cancelPendingSeek?.()
    this.scrubbing = true
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume()
    }
    this.rampMusicGain(0.0001, 0.05)
    this.fadeTimer = window.setTimeout(() => {
      this.fadeTimer = 0
      if (this.scrubbing) {
        this.audio.pause()
      }
    }, 55)
  }

  /** Update scratch noise & throttled <audio>.currentTime while dragging the vinyl. */
  scrubTo(seconds: number, speed: number) {
    const t = this.ctx.currentTime
    const absSpeed = Math.abs(speed)
    const scratchLevel = absSpeed > 0.08 ? Math.min(1, absSpeed * 0.35) * 0.24 : 0
    this.scratchGain.gain.setTargetAtTime(scratchLevel, t, 0.025)
    if (absSpeed > 0.08) {
      this.scratchFilter.frequency.setTargetAtTime(650 + Math.min(4, absSpeed) * 1150, t, 0.02)
    }

    const now = performance.now()
    const dur = this.duration()
    const clamped = dur > 0 ? Math.max(0, Math.min(dur - 0.05, seconds)) : Math.max(0, seconds)
    if (now - this.lastSeekAt > 75 && Math.abs(this.currentTime() - clamped) > 0.04) {
      this.lastSeekAt = now
      try {
        this.audio.currentTime = clamped
      } catch {
        // Ignore seek errors while metadata is still loading.
      }
    }
  }

  /** End a vinyl scrub gesture: land cleanly at the scrubbed timestamp and optionally resume. */
  endScrub(seconds: number, resumePlayback: boolean, didSeek: boolean) {
    this.clearFadeTimer()
    this.scrubbing = false
    const t = this.ctx.currentTime
    this.scratchGain.gain.setTargetAtTime(0, t, 0.03)
    this.audio.playbackRate = 1
    this.tone.frequency.setTargetAtTime(20000, t, 0.03)

    if (didSeek && this.audio.currentSrc) {
      const dur = this.duration()
      const clamped = dur > 0 ? Math.max(0, Math.min(dur - 0.05, seconds)) : Math.max(0, seconds)
      try {
        this.audio.currentTime = clamped
      } catch {
        // Ignore seek errors.
      }
    }

    if (resumePlayback) {
      this.wantPlaying = true
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume()
      }
      this.rampMusicGain(1, 0.16, 0.0001)
      void this.audio.play().catch(() => {})
    } else {
      this.wantPlaying = false
      this.audio.pause()
      this.rampMusicGain(0.0001, 0.08)
    }
  }

  /** Subtle tactile groove-stop thump + detent click when dragging hits track start/end. */
  playEdgeBump(edge: 'start' | 'end') {
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume()
    }
    const t = this.ctx.currentTime

    // Low pitched thump body.
    const osc = this.ctx.createOscillator()
    const bodyGain = this.ctx.createGain()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(edge === 'start' ? 145 : 195, t)
    osc.frequency.exponentialRampToValueAtTime(edge === 'start' ? 48 : 72, t + 0.095)
    bodyGain.gain.setValueAtTime(0.001, t)
    bodyGain.gain.linearRampToValueAtTime(0.38, t + 0.006)
    bodyGain.gain.exponentialRampToValueAtTime(0.001, t + 0.11)
    osc.connect(bodyGain).connect(this.masterGain)
    osc.start(t)
    osc.stop(t + 0.12)

    // Short filtered detent click.
    const click = this.ctx.createBufferSource()
    click.buffer = this.noise
    const filter = this.ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = 900
    filter.Q.value = 2.2
    const clickGain = this.ctx.createGain()
    clickGain.gain.setValueAtTime(0.14, t)
    clickGain.gain.exponentialRampToValueAtTime(0.001, t + 0.024)
    click.connect(filter).connect(clickGain).connect(this.masterGain)
    click.start(t, Math.random(), 0.03)
  }

  setVolume(vol: number) {
    const v = Math.max(0, Math.min(1, vol))
    this.masterGain.gain.setTargetAtTime(v, this.ctx.currentTime, 0.03)
  }

  currentTime() {
    return Number.isFinite(this.audio.currentTime) ? this.audio.currentTime : 0
  }

  duration() {
    return Number.isFinite(this.audio.duration) && this.audio.duration > 0 ? this.audio.duration : 0
  }

  connectPurr(node: AudioNode) {
    node.connect(this.masterGain)
  }

  /** Overall loudness of the low end, 0–1, for the halo. */
  level() {
    this.analyser.getByteFrequencyData(this.bins)
    let sum = 0
    for (let i = 1; i < 9; i++) sum += this.bins[i]
    return sum / (8 * 255)
  }

  spectrum() {
    this.analyser.getByteFrequencyData(this.bins)
    return this.bins
  }

  dispose() {
    this.clearFadeTimer()
    this.cancelPendingSeek?.()
    this.scrubbing = false
    this.wantPlaying = false
    this.audio.pause()
    this.audio.src = ''
    void this.ctx.close()
  }
}

// Real recording: "Purring Cat - Bertie" by jim_mowatt (public domain).
// https://commons.wikimedia.org/wiki/File:Purring_cat_bertie.ogg
let purrBuffer: AudioBuffer | null = null
let purrLoading: Promise<AudioBuffer> | null = null

function preloadPurr(context?: BaseAudioContext): Promise<AudioBuffer> {
  if (purrBuffer) return Promise.resolve(purrBuffer)
  if (purrLoading) return purrLoading
  purrLoading = (async () => {
    const response = await fetch(purrUrl)
    if (!response.ok) throw new Error(`Could not load purr recording (${response.status})`)
    const data = await response.arrayBuffer()
    const decoder = context && context.state !== 'closed'
      ? context
      : new OfflineAudioContext(1, 1, 44100)
    try {
      purrBuffer = await decoder.decodeAudioData(data.slice(0))
    } catch (error) {
      // The deck may have been disposed while the recording was downloading.
      if (decoder instanceof OfflineAudioContext) throw error
      purrBuffer = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(data)
    }
    return purrBuffer
  })().catch((error: unknown) => {
    purrLoading = null
    throw error
  })
  return purrLoading
}

// Decode before the visitor pets the avatar, even if they haven't started the music.
if (typeof window !== 'undefined') void preloadPurr().catch(() => {})

/** Recorded purr, available before the turntable itself has been started. */
export class PurrSound {
  private ownCtx: AudioContext | null = null
  private ownGain: GainNode | null = null
  private source: AudioBufferSourceNode | null = null
  private output: GainNode | null = null
  private generation = 0
  private volume: number

  constructor(volume: number) {
    this.volume = volume
    void preloadPurr().catch(() => {})
  }

  play(deck: AudioDeck | null) {
    this.stop()
    const generation = this.generation
    try {
      let ctx: AudioContext
      if (deck && deck.ctx.state !== 'closed') {
        ctx = deck.ctx
      } else {
        if (!this.ownCtx || this.ownCtx.state === 'closed') {
          this.ownCtx = new AudioContext()
          this.ownGain = this.ownCtx.createGain()
          this.ownGain.gain.value = this.volume
          this.ownGain.connect(this.ownCtx.destination)
        }
        ctx = this.ownCtx
      }

      const requestedAt = performance.now()
      const start = () => {
        if (generation !== this.generation || ctx.state !== 'running' || !purrBuffer) return
        const elapsed = (performance.now() - requestedAt) / 1000
        // Don't let a blocked context start a late purr after the animation has ended.
        if (elapsed > 0.35) return
        try {
          const source = ctx.createBufferSource()
          source.buffer = purrBuffer
          const output = ctx.createGain()
          output.gain.value = 1.0
          source.connect(output)
          if (deck && deck.ctx === ctx) {
            deck.connectPurr(output)
          } else if (this.ownGain && this.ownCtx === ctx) {
            output.connect(this.ownGain)
          }
          this.source = source
          this.output = output
          source.onended = () => {
            source.disconnect()
            output.disconnect()
            if (this.source === source) {
              this.source = null
              this.output = null
            }
          }
          source.start(ctx.currentTime, elapsed > 0.05 ? elapsed : 0)
        } catch {
          // Petting can still animate if audio output is unavailable.
        }
      }

      if (ctx.state === 'running' && purrBuffer) {
        start()
      } else {
        const ready = ctx.state === 'running' ? Promise.resolve() : ctx.resume()
        void Promise.all([ready, preloadPurr(ctx)]).then(start).catch(() => {})
      }
    } catch {
      // Browsers may block audio until the visitor has interacted with the page.
    }
  }

  setVolume(volume: number) {
    this.volume = Math.max(0, Math.min(1, volume))
    if (this.ownCtx && this.ownGain && this.ownCtx.state !== 'closed') {
      this.ownGain.gain.setTargetAtTime(this.volume, this.ownCtx.currentTime, 0.03)
    }
  }

  stop() {
    this.generation++
    if (this.source) {
      try {
        this.source.stop()
      } catch {
        // Already stopped.
      }
      this.source.disconnect()
      this.output?.disconnect()
      this.source = null
      this.output = null
    }
  }

  dispose() {
    this.stop()
    if (this.ownCtx && this.ownCtx.state !== 'closed') void this.ownCtx.close().catch(() => {})
    this.ownCtx = null
    this.ownGain = null
  }
}
