import React, { useEffect, useState } from 'react'
import { Minus, Square, Copy, X } from 'lucide-react'
import logoImg from '../../../../resources/icon.png'

export const TitleBar: React.FC = () => {
  const [isMaximized, setIsMaximized] = useState(false)

  useEffect(() => {
    if (window.api?.isWindowMaximized) {
      window.api.isWindowMaximized().then(setIsMaximized)
    }
    if (window.api?.onWindowMaximizedChanged) {
      const unsub = window.api.onWindowMaximizedChanged((maximized) => {
        setIsMaximized(maximized)
      })
      return () => unsub()
    }
    return undefined
  }, [])

  const handleMinimize = () => {
    window.api?.minimizeWindow?.()
  }

  const handleMaximize = async () => {
    if (window.api?.maximizeWindow) {
      const nextState = await window.api.maximizeWindow()
      setIsMaximized(nextState)
    }
  }

  const handleClose = () => {
    window.api?.closeWindow?.()
  }

  return (
    <header
      className="h-8 w-full bg-[var(--rail-bg,#07080b)] border-b border-[var(--border-color,rgba(255,255,255,0.06))] flex items-center justify-between select-none z-50 shrink-0 transition-colors duration-200"
      style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
    >
      {/* Left: Branding & App Title */}
      <div className="flex items-center space-x-2.5 px-3">
        <div className="w-4 h-4 rounded flex items-center justify-center overflow-hidden pointer-events-none">
          <img src={logoImg} alt="Facebook Manager" className="w-full h-full object-contain" />
        </div>
        <span className="text-[11px] font-semibold text-[var(--text-primary,#ffffff)] tracking-wide font-sans pointer-events-none">
          Facebook Manager
        </span>
        <span className="text-[9px] font-mono font-semibold px-1.5 py-0.2 rounded bg-white/[0.04] border border-[var(--border-color,rgba(255,255,255,0.08))] text-[var(--text-muted,#64748b)] pointer-events-none">
          v1.0.0
        </span>
      </div>

      {/* Center Draggable Spacer */}
      <div className="flex-1 h-full" />

      {/* Right: Custom Titanium Window Controls */}
      <div
        className="flex items-center h-full"
        style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
      >
        {/* Minimize Button */}
        <button
          type="button"
          onClick={handleMinimize}
          className="titlebar-btn w-11 h-full flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
          title="Minimize"
          aria-label="Minimize"
        >
          <Minus className="w-3.5 h-3.5" strokeWidth={2} />
        </button>

        {/* Maximize / Restore Button */}
        <button
          type="button"
          onClick={handleMaximize}
          className="titlebar-btn w-11 h-full flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
          title={isMaximized ? 'Restore Down' : 'Maximize'}
          aria-label={isMaximized ? 'Restore Down' : 'Maximize'}
        >
          {isMaximized ? (
            <Copy className="w-3 h-3 text-slate-300 rotate-180" strokeWidth={1.8} />
          ) : (
            <Square className="w-3 h-3 text-slate-300" strokeWidth={1.8} />
          )}
        </button>

        {/* Close Button */}
        <button
          type="button"
          onClick={handleClose}
          className="titlebar-btn w-11 h-full flex items-center justify-center text-slate-400 hover:text-white hover:bg-[#e81123] transition-colors cursor-pointer group"
          title="Close"
          aria-label="Close"
        >
          <X
            className="w-4 h-4 text-slate-300 group-hover:text-white transition-colors"
            strokeWidth={2}
          />
        </button>
      </div>
    </header>
  )
}
