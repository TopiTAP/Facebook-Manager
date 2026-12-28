/** Move rows inside the current filter, leaving every hidden row in its original slot. */
export function moveVisible<T extends { id: string }>(
  queue: T[],
  visible: T[],
  from: string,
  to: string
): T[] {
  const start = visible.findIndex((row) => row.id === from)
  const end = visible.findIndex((row) => row.id === to)
  if (start < 0 || end < 0 || start === end) return queue
  const ordered = [...visible]
  const [moved] = ordered.splice(start, 1)
  ordered.splice(end, 0, moved)
  const ids = new Set(visible.map((row) => row.id))
  let next = 0
  return queue.map((row) => (ids.has(row.id) ? ordered[next++] : row))
}
