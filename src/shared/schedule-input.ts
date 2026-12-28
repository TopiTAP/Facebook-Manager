// Keep the original timestamp (including its UTC offset) until the user edits it.
// A datetime-local control cannot distinguish the two occurrences of a repeated DST hour.
export function scheduleInput(value?: string): string {
  if (!value) return ''
  if (!/(Z|[+-]\d\d:\d\d)$/.test(value)) return value
  const time = new Date(value)
  if (!Number.isFinite(time.getTime())) return ''
  const local = new Date(time.getTime() - time.getTimezoneOffset() * 60000).toISOString()
  return local.slice(0, time.getMilliseconds() ? 23 : time.getSeconds() ? 19 : 16)
}

// Compute elapsed intervals as instants so the repeated local hour stays unambiguous.
export function campaignTime(start: string, hours: number, index: number): string {
  const date = new Date(start)
  if (
    !Number.isFinite(date.getTime()) ||
    scheduleInput(date.toISOString()) !== start ||
    !Number.isInteger(hours) ||
    hours < 1 ||
    hours > 72
  )
    return ''
  const time = new Date(date.getTime() + index * hours * 3600000)
  return Number.isFinite(time.getTime()) && time.getUTCFullYear() <= 9999 ? time.toISOString() : ''
}
