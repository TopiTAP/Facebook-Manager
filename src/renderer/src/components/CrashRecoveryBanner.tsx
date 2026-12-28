import React, { useEffect, useState } from 'react'
import { AlertTriangle, Play, X, CheckCircle2 } from 'lucide-react'
import { CrashRecoveryReport } from '../../../shared/types'

interface CrashRecoveryBannerProps {
  onQueueStarted?: () => void
}

export const CrashRecoveryBanner: React.FC<CrashRecoveryBannerProps> = ({ onQueueStarted }) => {
  const [report, setReport] = useState<CrashRecoveryReport | null>(null)
  const [isResuming, setIsResuming] = useState(false)
  const [resumed, setResumed] = useState(false)

  useEffect(() => {
    // Check initial report on mount
    if (window.api?.getCrashRecoveryReport) {
      window.api
        .getCrashRecoveryReport()
        .then((rep) => {
          if (rep && rep.recoveredCount > 0) {
            setReport(rep)
          }
        })
        .catch(() => null)
    }

    // Listen for real-time recovery detected event
    if (window.api?.onCrashRecoveryDetected) {
      const cleanup = window.api.onCrashRecoveryDetected((rep) => {
        if (rep && rep.recoveredCount > 0) {
          setReport(rep)
        }
      })
      return cleanup
    }
    return undefined
  }, [])

  if (!report || report.recoveredCount <= 0) return null

  const handleResume = async () => {
    setIsResuming(true)
    try {
      if (window.api?.resumeCrashedQueue) {
        if (!(await window.api.resumeCrashedQueue())) return
      }
      setResumed(true)
      onQueueStarted?.()
      setTimeout(() => {
        handleDismiss()
      }, 3000)
    } catch (err) {
      console.error('Failed to resume queue:', err)
    } finally {
      setIsResuming(false)
    }
  }

  const handleDismiss = async () => {
    try {
      if (window.api?.dismissCrashRecovery) {
        await window.api.dismissCrashRecovery()
      }
    } catch {}
    setReport(null)
  }

  return (
    <div className="relative mx-4 mt-3 mb-1 overflow-hidden rounded-xl border border-amber-500/40 bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-transparent p-3.5 shadow-lg backdrop-blur-md">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/20 text-amber-400 border border-amber-500/30">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-amber-200">Crash Recovery Active</span>
              <span className="rounded-md bg-amber-500/20 px-2 py-0.5 text-[11px] font-mono font-bold text-amber-300 border border-amber-500/30">
                {report.recoveredCount} {report.recoveredCount === 1 ? 'task' : 'tasks'} restored
              </span>
            </div>
            <p className="text-xs text-slate-300 mt-0.5">
              Interrupted jobs are held for review. Verify their outcomes in Meta before recreating
              them.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {resumed ? (
            <div className="flex items-center gap-1.5 rounded-lg bg-emerald-500/20 border border-emerald-500/40 px-3 py-1.5 text-xs font-bold text-emerald-300">
              <CheckCircle2 className="h-4 w-4" />
              Queue Resumed!
            </div>
          ) : (
            <button
              onClick={handleResume}
              disabled={isResuming}
              className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-2 text-xs font-extrabold text-white shadow-md shadow-blue-600/30 transition-all hover:from-blue-500 hover:to-indigo-500 active:scale-95 cursor-pointer disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              {isResuming ? 'Resuming...' : 'Start other pending posts'}
            </button>
          )}

          <button
            onClick={handleDismiss}
            title="Dismiss recovery notice"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800/60 hover:text-white transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  )
}
