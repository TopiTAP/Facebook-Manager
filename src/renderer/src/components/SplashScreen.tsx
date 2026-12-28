import React, { useEffect, useState } from 'react'
import {
  Sparkles,
  RefreshCw,
  FolderCheck,
  Shield,
  Cpu,
  CheckCircle2,
  Users,
  Check
} from 'lucide-react'
import logoImg from '../../../../resources/icon.png'

interface SplashScreenProps {
  isFading?: boolean
  step?: string
  subText?: string
  percent?: number
  detectedEngine?: string
  profilesLoaded?: number
}

export const SplashScreen: React.FC<SplashScreenProps> = ({
  isFading = false,
  step,
  subText,
  percent = 50,
  detectedEngine,
  profilesLoaded
}) => {
  const [dots, setDots] = useState('')

  useEffect(() => {
    const dotInterval = setInterval(() => {
      setDots((prev) => (prev.length >= 3 ? '' : prev + '.'))
    }, 350)

    return () => clearInterval(dotInterval)
  }, [])

  const currentPercent = Math.min(100, Math.max(0, percent))
  const isComplete = currentPercent >= 100

  // Accurate subsystem completion stages
  const stages = [
    { label: 'Local preferences', done: currentPercent >= 30 },
    {
      label: detectedEngine ? `Browser: ${detectedEngine}` : 'Browser discovery',
      done: currentPercent >= 55
    },
    {
      label: profilesLoaded !== undefined ? `Profiles: ${profilesLoaded} Loaded` : 'Local profiles',
      done: currentPercent >= 80
    },
    { label: 'Queues & Automation Pipe', done: currentPercent >= 95 }
  ]

  return (
    <div
      className={`fixed inset-0 w-screen h-screen z-[99999] flex items-center justify-center bg-black/60 select-none font-sans transition-all duration-700 ease-out ${
        isFading ? 'opacity-0 scale-[0.98] pointer-events-none' : 'opacity-100 scale-100'
      }`}
      style={{
        backdropFilter: 'blur(28px)',
        WebkitBackdropFilter: 'blur(28px)'
      }}
    >
      {/* Dynamic ambient backdrop light blooms */}
      <div className="absolute w-[500px] h-[500px] bg-blue-600/15 rounded-full blur-[140px] pointer-events-none -top-10 -left-10 animate-pulse" />
      <div className="absolute w-[500px] h-[500px] bg-indigo-600/15 rounded-full blur-[140px] pointer-events-none -bottom-10 -right-10" />

      {/* Floating Centered Titanium Glassmorphism Slab */}
      <div className="relative w-[440px] rounded-3xl bg-[#0d1017]/85 backdrop-blur-2xl border border-white/[0.14] shadow-[0_25px_80px_rgba(0,0,0,0.9),inset_0_1px_0_rgba(255,255,255,0.18)] flex flex-col items-center justify-between p-7 overflow-hidden z-10">
        {/* Subtle top branding */}
        <div className="flex items-center justify-between w-full mb-5">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-lg bg-blue-500/15 border border-blue-500/30 flex items-center justify-center">
              <Sparkles className="w-3.5 h-3.5 text-blue-400" />
            </div>
            <div className="flex flex-col">
              <span className="text-[11px] font-bold text-white tracking-wider uppercase">
                Facebook Manager
              </span>
              <span className="text-[9px] text-slate-400 font-mono tracking-widest uppercase">
                Titanium Edition
              </span>
            </div>
          </div>
          <span className="text-[11px] font-mono font-bold text-sky-400 bg-sky-500/10 border border-sky-500/30 px-2.5 py-0.5 rounded-full">
            {currentPercent}%
          </span>
        </div>

        {/* Center Minimalist Logo with Chamfered Frame & Ambient Glow */}
        <div className="relative mb-4 flex items-center justify-center">
          <div className="absolute w-24 h-24 bg-blue-500/20 rounded-full blur-xl animate-pulse pointer-events-none" />
          <div className="relative w-20 h-20 rounded-2xl border border-white/[0.16] flex items-center justify-center bg-gradient-to-b from-white/[0.12] via-white/[0.04] to-transparent shadow-2xl overflow-hidden p-2">
            <img
              src={logoImg}
              alt="Facebook Manager"
              className="w-full h-full object-contain rounded-xl drop-shadow-md"
            />
          </div>
        </div>

        {/* Title */}
        <h2 className="text-sm font-bold text-white tracking-tight mb-2 text-center">
          {isComplete ? 'Workspace ready' : 'Opening workspace'}
        </h2>

        {/* Precision Progress Bar with smooth dynamic fill */}
        <div className="w-full max-w-[320px] bg-black/60 rounded-full h-2 p-0.5 border border-white/[0.1] mb-3 overflow-hidden shadow-inner">
          <div
            className="h-full bg-gradient-to-r from-blue-500 via-sky-400 to-emerald-400 rounded-full transition-all duration-300 ease-out shadow-sm shadow-sky-500/50"
            style={{ width: `${currentPercent}%` }}
          />
        </div>

        {/* Live Step Status text with spinner / check */}
        <div className="w-full flex flex-col items-center justify-center mb-4 space-y-0.5 text-center min-h-[36px]">
          <p className="text-xs text-slate-200 font-semibold tracking-wide flex items-center justify-center gap-2">
            {isComplete ? (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5 text-sky-400 animate-spin shrink-0" />
            )}
            <span className="truncate">{step || 'Hydrating Workspace...'}</span>
            {!isComplete && <span className="w-3 text-left text-sky-400 font-bold">{dots}</span>}
          </p>
          {subText && (
            <p className="text-[10px] text-slate-400 font-mono truncate max-w-[360px]">{subText}</p>
          )}
        </div>

        {/* Subsystem Readiness Checklist */}
        <div className="w-full grid grid-cols-2 gap-1.5 mb-4 p-2.5 rounded-xl bg-black/30 border border-white/[0.06]">
          {stages.map((st, idx) => (
            <div key={idx} className="flex items-center gap-1.5 text-[10px]">
              {st.done ? (
                <div className="w-3.5 h-3.5 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                  <Check className="w-2.5 h-2.5 stroke-[3]" />
                </div>
              ) : (
                <div className="w-3.5 h-3.5 rounded-full bg-slate-800 text-slate-500 flex items-center justify-center shrink-0">
                  <span className="w-1 h-1 rounded-full bg-slate-400" />
                </div>
              )}
              <span
                className={`truncate ${st.done ? 'text-slate-300 font-medium' : 'text-slate-500'}`}
              >
                {st.label}
              </span>
            </div>
          ))}
        </div>

        {/* Card Footer Badges */}
        <div className="w-full pt-3 border-t border-white/[0.08] flex items-center justify-between text-[10px] text-slate-400 font-mono">
          <span
            className="flex items-center gap-1 text-emerald-400"
            title="Local Data vault connected"
          >
            <FolderCheck className="w-3 h-3" /> Data/ Ready
          </span>
          <span className="flex items-center gap-1 text-sky-300" title="Browser for external links">
            <Cpu className="w-3 h-3 text-sky-400" /> {detectedEngine || 'Checking…'}
          </span>
          {profilesLoaded !== undefined && profilesLoaded > 0 ? (
            <span
              className="flex items-center gap-1 text-indigo-300"
              title="Loaded Facebook Profiles"
            >
              <Users className="w-3 h-3 text-indigo-400" /> {profilesLoaded} Profile
              {profilesLoaded > 1 ? 's' : ''}
            </span>
          ) : (
            <span className="flex items-center gap-1 text-slate-300" title="Local workspace">
              <Shield className="w-3 h-3 text-slate-400" /> Local workspace
            </span>
          )}
        </div>
      </div>
    </div>
  )
}
