import type { ReelPost } from './types'

export function isPendingPost(row: ReelPost): boolean {
  return row.status === 'idle' && (row.publishMode === 'now' || row.publishMode === 'schedule')
}

// Campaign files need lossless round trips. These exports are for reading in spreadsheets.
export function reportCsv(headers: string[], rows: (string | number | undefined)[][]): string {
  const cell = (value: string | number | undefined): string => {
    const text = String(value ?? '')
    const prefix = typeof value === 'string' && /^[\s\uFEFF]*[=+@-]/.test(text) ? "'" : ''
    return `"${prefix}${text.replace(/"/g, '""')}"`
  }
  return '\uFEFF' + [headers, ...rows].map((row) => row.map(cell).join(',')).join('\r\n')
}

export function historyPage(row: ReelPost): string {
  return (
    row.targetPageId?.replace(/^page_/, '') ||
    `legacy:${row.targetProfileId || ''}:${row.targetPageName || ''}`
  )
}

export function historyPageLabel(row: ReelPost): string {
  return `${row.targetPageName || 'Page'} · ${row.targetPageId ? historyPage(row) : 'ID unavailable'}`
}

export function publishedRows(rows: ReelPost[]): ReelPost[] {
  return rows.filter((row) => row.status === 'completed' && row.outcome === 'published')
}

export function publicationDay(time: string | number | undefined): string {
  if (time === undefined) return ''
  const date = new Date(time)
  if (!Number.isFinite(date.getTime())) return ''
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].join('-')
}
