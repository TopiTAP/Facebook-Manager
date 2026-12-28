import { useEffect, useState } from 'react'
import type { DetectedBrowser, SystemDiagnostics } from '../../../shared/types'

export function BrowserPicker({
  value,
  saved,
  onBrowserDetected,
  onChange
}: {
  value: string
  saved: string
  onBrowserDetected: (browser: DetectedBrowser | null) => void
  onChange: (path: string) => void
}): React.JSX.Element {
  const [installed, setInstalled] = useState<DetectedBrowser[]>([])
  const [selected, setSelected] = useState<DetectedBrowser | null>(null)
  const [tools, setTools] = useState<SystemDiagnostics['mediaTools']>()
  const [revision, refresh] = useState(0)
  const [message, setMessage] = useState('')
  useEffect(() => {
    let active = true
    const preview = window.api.getBestBrowser(value)
    Promise.all([
      window.api.getInstalledBrowsers(),
      preview,
      saved === value ? preview : window.api.getBestBrowser(saved),
      window.api.getDiagnostics()
    ])
      .then(([list, best, current, system]) => {
        if (active) {
          onBrowserDetected(current)
          setInstalled(list)
          setSelected(best)
          setTools(system.mediaTools)
          setMessage('')
        }
      })
      .catch(() => {
        if (active) setMessage('Browser scan failed. Try again.')
      })
    return () => {
      active = false
    }
  }, [revision, value, saved, onBrowserDetected])
  const choose = async (): Promise<void> => {
    try {
      const path = await window.api.selectExecutable(value)
      if (!path) return
      if (!(await window.api.getBestBrowser(path))) {
        setMessage('Choose a supported browser executable.')
        return
      }
      onChange(path)
    } catch {
      setMessage('Unable to select a browser.')
    }
  }
  return (
    <section className="theme-card p-5 rounded-2xl space-y-3 text-sm">
      <h3 className="font-bold">Browser for external links</h3>
      <div className="flex flex-wrap gap-3 items-center">
        <select
          aria-label="Browser"
          className="p-2 rounded-lg bg-slate-800 text-white"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        >
          <option value="">Auto · Edge, Chrome, then other installed browsers</option>
          {installed.map((b) => (
            <option key={b.executablePath} value={b.executablePath}>
              {b.name}
            </option>
          ))}
          {value && !installed.some((b) => b.executablePath === value) && (
            <option value={value}>{selected ? 'Custom browser' : 'Missing selection'}</option>
          )}
        </select>
        <button className="theme-btn-secondary rounded-lg py-2 px-4" onClick={() => void choose()}>
          Choose file
        </button>
        <button
          className="theme-btn-secondary rounded-lg py-2 px-4"
          onClick={() => refresh((v) => v + 1)}
        >
          Rescan
        </button>
      </div>
      <p role="status">
        {message ||
          (!tools
            ? 'Looking for browsers…'
            : selected
              ? `Detected: ${selected.name}.${saved === value ? '' : ' Save changes to use this selection.'}`
              : 'Browser unavailable. Install a supported browser, choose Auto or rescan. Local editing remains available.')}
      </p>
      {tools && (
        <p className="text-xs text-slate-400">
          Media tools · FFmpeg {tools.ffmpeg ? 'found' : 'missing'} · FFprobe{' '}
          {tools.ffprobe ? 'found' : 'missing'} · yt-dlp {tools.ytDlp ? 'found' : 'missing'}
        </p>
      )}
    </section>
  )
}
