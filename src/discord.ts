import { useEffect, useState } from 'react'

export type DiscordStatus = 'online' | 'idle' | 'dnd' | 'offline'

export type DiscordButton = {
  label: string
  url: string
}

export type DiscordActivity = {
  label: string
  name: string
  details?: string
  state?: string
  imageUrl?: string
  largeText?: string
  smallImageUrl?: string
  smallText?: string
  startedAt?: number
  buttons?: DiscordButton[]
}

export type DiscordPresence = {
  status: DiscordStatus
  displayName?: string
  avatarUrl?: string
  avatarDecorationUrl?: string
  customStatus?: string
  customEmoji?: string
  customEmojiUrl?: string
  activity?: DiscordActivity
  isLive: boolean
}

type LanyardUser = {
  id: string
  username: string
  global_name?: string | null
  display_name?: string | null
  avatar?: string | null
  avatar_decoration_data?: {
    asset: string
    sku_id?: string
  } | null
}

type LanyardActivity = {
  type: number
  name: string
  state?: string
  details?: string
  application_id?: string
  emoji?: {
    id?: string
    name?: string
    animated?: boolean
  }
  assets?: {
    large_image?: string
    large_text?: string
    small_image?: string
    small_text?: string
  }
  timestamps?: {
    start?: number
    end?: number
  }
  buttons?: string[]
  metadata?: {
    button_urls?: string[]
  }
}

type LanyardSpotify = {
  song: string
  artist: string
  album: string
  album_art_url?: string
  timestamps?: {
    start?: number
    end?: number
  }
}

type LanyardData = {
  discord_user?: LanyardUser
  discord_status: DiscordStatus
  activities?: LanyardActivity[]
  listening_to_spotify?: boolean
  spotify?: LanyardSpotify | null
}

function activityVerb(type: number): string {
  switch (type) {
    case 1:
      return 'Streaming'
    case 2:
      return 'Listening to'
    case 3:
      return 'Watching'
    case 5:
      return 'Competing in'
    default:
      return 'Playing'
  }
}

function resolveAssetUrl(raw: string | undefined, applicationId?: string): string | undefined {
  if (!raw) return undefined
  if (raw.startsWith('mp:external/')) {
    return `https://media.discordapp.net/external/${raw.slice('mp:external/'.length)}`
  }
  if (raw.startsWith('http://') || raw.startsWith('https://')) {
    return raw
  }
  if (applicationId) {
    return `https://cdn.discordapp.com/app-assets/${applicationId}/${raw}.png`
  }
  return undefined
}

function parseButtons(activity: LanyardActivity): DiscordButton[] | undefined {
  const labels = activity.buttons ?? []
  const urls = activity.metadata?.button_urls ?? []
  const result: DiscordButton[] = []
  for (let i = 0; i < labels.length; i++) {
    const label = labels[i]?.trim()
    const url = urls[i]?.trim()
    if (label && url && (url.startsWith('https://') || url.startsWith('http://'))) {
      result.push({ label, url })
    }
  }
  return result.length > 0 ? result : undefined
}

function parseLanyardData(data: LanyardData): DiscordPresence {
  const user = data.discord_user
  const displayName = user?.display_name || user?.global_name || user?.username || undefined
  const avatarUrl =
    user?.id && user.avatar
      ? `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.${user.avatar.startsWith('a_') ? 'gif' : 'webp'}?size=256`
      : undefined
  const avatarDecorationUrl = user?.avatar_decoration_data?.asset
    ? `https://cdn.discordapp.com/avatar-decoration-presets/${user.avatar_decoration_data.asset}.png?size=240&passthrough=true`
    : undefined

  const activities = data.activities ?? []
  const custom = activities.find((a) => a.type === 4)
  const customEmoji = custom?.emoji && !custom.emoji.id ? custom.emoji.name : undefined
  const customEmojiUrl = custom?.emoji?.id
    ? `https://cdn.discordapp.com/emojis/${custom.emoji.id}.${custom.emoji.animated ? 'gif' : 'webp'}?size=44`
    : undefined
  const customStatus = custom?.state?.trim() || undefined

  let activity: DiscordActivity | undefined

  if (data.listening_to_spotify && data.spotify) {
    activity = {
      label: 'Listening to',
      name: data.spotify.song,
      details: data.spotify.artist,
      state: data.spotify.album,
      imageUrl: data.spotify.album_art_url,
      startedAt: data.spotify.timestamps?.start,
    }
  } else {
    const rpc = activities.find((a) => a.type !== 4)
    if (rpc) {
      activity = {
        label: activityVerb(rpc.type),
        name: rpc.name,
        details: rpc.details,
        state: rpc.state,
        imageUrl: resolveAssetUrl(rpc.assets?.large_image, rpc.application_id),
        largeText: rpc.assets?.large_text,
        smallImageUrl: resolveAssetUrl(rpc.assets?.small_image, rpc.application_id),
        smallText: rpc.assets?.small_text,
        startedAt: rpc.timestamps?.start,
        buttons: parseButtons(rpc),
      }
    }
  }

  return {
    status: data.discord_status || 'offline',
    displayName,
    avatarUrl,
    avatarDecorationUrl,
    customStatus,
    customEmoji,
    customEmojiUrl,
    activity,
    isLive: true,
  }
}

/**
 * Fetches live Discord user info, avatar, avatar decoration, status & Rich Presence
 * via Lanyard (REST initial load + WebSocket live updates).
 */
export function useDiscordPresence(userId: string, fallback: DiscordPresence): DiscordPresence {
  const [presence, setPresence] = useState<DiscordPresence>(fallback)
  const trimmedId = userId.trim()

  useEffect(() => {
    if (!trimmedId) {
      setPresence(fallback)
      return
    }

    let cancelled = false
    let ws: WebSocket | null = null
    let heartbeat = 0

    // Fast initial REST fetch so profile & status render immediately before WS handshake.
    fetch(`https://api.lanyard.rest/v1/users/${encodeURIComponent(trimmedId)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { success?: boolean; data?: LanyardData } | null) => {
        if (!cancelled && json?.success && json.data) {
          setPresence(parseLanyardData(json.data))
        }
      })
      .catch(() => {
        // Keep fallback silently if offline or unreachable.
      })

    try {
      ws = new WebSocket('wss://api.lanyard.rest/socket')
      ws.onmessage = (event) => {
        if (cancelled) return
        try {
          const msg = JSON.parse(String(event.data)) as {
            op: number
            t?: string
            d?: LanyardData & { heartbeat_interval?: number }
          }
          if (msg.op === 1 && msg.d?.heartbeat_interval) {
            ws?.send(JSON.stringify({ op: 2, d: { subscribe_to_id: trimmedId } }))
            window.clearInterval(heartbeat)
            heartbeat = window.setInterval(() => {
              if (ws?.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({ op: 3 }))
              }
            }, msg.d.heartbeat_interval)
          } else if (msg.op === 0 && (msg.t === 'INIT_STATE' || msg.t === 'PRESENCE_UPDATE') && msg.d) {
            setPresence(parseLanyardData(msg.d))
          }
        } catch {
          // Ignore malformed frames.
        }
      }
      ws.onerror = () => {
        // Keep fallback or last known presence.
      }
    } catch {
      // WebSocket unavailable.
    }

    return () => {
      cancelled = true
      window.clearInterval(heartbeat)
      if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
        ws.close()
      }
    }
  }, [trimmedId, fallback])

  return presence
}
