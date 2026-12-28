import React from 'react'
import { Users, Flag, Layers, ShieldCheck, Play, Pause, Plus, AlertOctagon } from 'lucide-react'

interface FleetPulseBarProps {
  profilesCount: number
  pagesCount: number
  queueCount: number
  canStart: boolean
  isQueueRunning: boolean
  isQueuePaused: boolean
  onOpenProfiles: () => void
  onStartQueue: () => void
  onPauseQueue: () => void
  onEmergencyStop?: () => void
}

export const FleetPulseBar: React.FC<FleetPulseBarProps> = ({
  profilesCount,
  pagesCount,
  queueCount,
  canStart,
  isQueueRunning,
  isQueuePaused,
  onOpenProfiles,
  onStartQueue,
  onPauseQueue,
  onEmergencyStop
}) => {
  return (
    <div className="mx-4 my-2 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-color)] bg-[var(--card-bg)] px-4 py-2.5 shadow-sm">
      {/* Left: Quick Fleet Metrics */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="flex items-center gap-2 rounded-lg bg-[var(--btn-secondary-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] border border-[var(--border-subtle)]">
          <Users className="h-3.5 w-3.5 text-blue-500" />
          <span>{profilesCount}</span>
          <span className="text-[var(--text-muted)] font-normal">Profiles</span>
        </div>

        <div className="flex items-center gap-2 rounded-lg bg-[var(--btn-secondary-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] border border-[var(--border-subtle)]">
          <Flag className="h-3.5 w-3.5 text-indigo-500" />
          <span>{pagesCount}</span>
          <span className="text-[var(--text-muted)] font-normal">Pages</span>
        </div>

        <div className="flex items-center gap-2 rounded-lg bg-[var(--btn-secondary-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] border border-[var(--border-subtle)]">
          <Layers className="h-3.5 w-3.5 text-amber-500" />
          <span>{queueCount}</span>
          <span className="text-[var(--text-muted)] font-normal">In Queue</span>
        </div>

        <div className="hidden sm:flex items-center gap-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1 text-[11px] font-medium text-emerald-400">
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>Confirmation required</span>
        </div>
      </div>

      {/* Right: Quick Action Buttons (Tactile SaaS Grade) */}
      <div className="flex items-center gap-2">
        <button
          onClick={onOpenProfiles}
          className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 via-blue-700 to-indigo-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-md shadow-blue-600/20 transition-all hover:brightness-110 active:scale-95 cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Local Profiles</span>
        </button>

        {isQueueRunning ? (
          <button
            onClick={onPauseQueue}
            className={`flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition-all active:scale-95 cursor-pointer ${
              isQueuePaused
                ? 'bg-amber-600 hover:bg-amber-500 text-white shadow-md shadow-amber-600/20'
                : 'bg-[var(--btn-secondary-bg)] hover:bg-[var(--btn-secondary-hover)] text-[var(--text-primary)] border border-[var(--border-color)]'
            }`}
          >
            {isQueuePaused ? (
              <>
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>Resume Queue</span>
              </>
            ) : (
              <>
                <Pause className="h-3.5 w-3.5" />
                <span>Pause Queue</span>
              </>
            )}
          </button>
        ) : (
          <button
            onClick={onStartQueue}
            disabled={!canStart}
            className="flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white px-3.5 py-1.5 text-xs font-bold shadow-md shadow-emerald-600/20 transition-all active:scale-95 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            <span>Start Queue</span>
          </button>
        )}

        {isQueueRunning && onEmergencyStop && (
          <button
            onClick={onEmergencyStop}
            title="Emergency Stop"
            className="flex items-center rounded-xl bg-rose-600/20 hover:bg-rose-600/30 text-rose-400 border border-rose-500/30 p-1.5 text-xs transition-all active:scale-95 cursor-pointer"
          >
            <AlertOctagon className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </div>
  )
}
