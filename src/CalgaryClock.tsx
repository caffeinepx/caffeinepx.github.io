import { useEffect, useState } from 'react'

const CALGARY = 'America/Edmonton'

const clockFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: CALGARY,
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
})

const partsFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: CALGARY,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
})

function getClockParts(date: Date) {
  const parts: Record<string, number> = {}
  for (const part of partsFormat.formatToParts(date)) {
    if (part.type !== 'literal') parts[part.type] = Number(part.value)
  }
  const calgaryAsUtc = Date.UTC(
    parts.year, parts.month - 1, parts.day,
    parts.hour % 24, parts.minute, parts.second,
  )
  const calgaryOffset = Math.round((calgaryAsUtc - Math.floor(date.getTime() / 1000) * 1000) / 60000)
  const visitorOffset = -date.getTimezoneOffset()
  const diff = calgaryOffset - visitorOffset
  const clock = clockFormat.format(date).replace(/\s+/g, ' ').toLowerCase()

  if (diff === 0) {
    return { clock, amount: null as string | null, suffix: 'same time as chu :3' }
  }

  const abs = Math.abs(diff)
  const hours = String(Number((abs / 60).toFixed(2)))
  const amount = abs % 15 === 0 ? `${hours}h` : `${Math.floor(abs / 60)}h ${abs % 60}m`
  return { clock, amount, suffix: `${diff > 0 ? 'ahead of chu' : 'behind chu'} :3` }
}

export default function CalgaryClock() {
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const update = () => setNow(new Date())
    const id = window.setInterval(update, 30000)
    document.addEventListener('visibilitychange', update)
    window.addEventListener('focus', update)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', update)
      window.removeEventListener('focus', update)
    }
  }, [])

  const visitorTime = now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).toLowerCase()
  const visitorZone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const { clock, amount, suffix } = getClockParts(now)

  return (
    <p className="vy-clock" title={`Calgary time · it's ${visitorTime} for chu${visitorZone ? ` (${visitorZone})` : ''}`}>
      <time dateTime={now.toISOString()}>
        {"it's "}
        <span className="vy-clock-accent">{clock}</span>
        {' for me '}
        <span className="vy-clock-dot" aria-hidden="true">·</span>
        {' '}
        {amount ? (
          <>
            <span className="vy-clock-accent">{amount}</span>
            {' '}
            {suffix}
          </>
        ) : (
          suffix
        )}
      </time>
    </p>
  )
}
