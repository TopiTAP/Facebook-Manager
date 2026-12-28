export function detectPlatform(url: string): 'tiktok' | 'youtube' | 'instagram' | 'unsupported' {
  try {
    if (/\s/.test(url.trim())) return 'unsupported'
    const parsed = new URL(url.trim())
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.port)
      return 'unsupported'
    const host = parsed.hostname
    if (/(^|\.)tiktok\.com$/.test(host)) return 'tiktok'
    if (/(^|\.)(youtube\.com|youtu\.be)$/.test(host)) return 'youtube'
    if (/(^|\.)(instagram\.com|instagr\.am)$/.test(host)) return 'instagram'
  } catch {
    return 'unsupported'
  }
  return 'unsupported'
}
