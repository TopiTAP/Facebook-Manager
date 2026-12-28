import { X, Keyboard } from 'lucide-react'
import { ModalFrame } from './ModalFrame'

interface KeyboardShortcutsModalProps {
  isOpen: boolean
  onClose: () => void
}

interface ShortcutGroup {
  category: string
  shortcuts: { keys: string[]; description: string }[]
}

const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    category: 'Global & Navigation',
    shortcuts: [
      { keys: ['Ctrl', 'K'], description: 'Open Command Palette' },
      { keys: ['Ctrl', 'P'], description: 'Open Command Palette (Alternative)' },
      { keys: ['?'], description: 'Toggle Keyboard Shortcuts Help' },
      { keys: ['F1'], description: 'Keyboard Shortcuts Help' },
      { keys: ['Ctrl', 'T'], description: 'Switch light or dark theme' },
      { keys: ['Ctrl', 'B'], description: 'Expand or collapse the sidebar' },
      { keys: ['Ctrl', '1'], description: 'Switch to Studio View' },
      { keys: ['Ctrl', '2'], description: 'Switch to Auto-Pilot Engine' },
      { keys: ['Ctrl', '3'], description: 'Switch to Bulk Downloader' },
      { keys: ['Ctrl', '4'], description: 'Switch to Local Profiles' },
      { keys: ['Ctrl', '5'], description: 'Switch to Pages Directory' },
      { keys: ['Ctrl', '6'], description: 'Switch to Add Facebook Page' },
      { keys: ['Ctrl', '7'], description: 'Switch to Bulk CSV Builder' },
      { keys: ['Ctrl', '8'], description: 'Switch to Queue Pipeline' },
      { keys: ['Ctrl', '9'], description: 'Switch to History & Logs' },
      { keys: ['Ctrl', '0'], description: 'Switch to Settings' }
    ]
  },
  {
    category: 'Queue Automation',
    shortcuts: [
      { keys: ['Ctrl', 'Space'], description: 'Start, pause or resume the queue' },
      { keys: ['Ctrl', 'Shift', 'E'], description: 'Emergency Stop (Abort active worker)' },
      { keys: ['Ctrl', 'Shift', 'I'], description: 'Interleave Queue (Round-Robin pages)' },
      { keys: ['Ctrl', 'Shift', 'P'], description: 'Align Queue to Peak Engagement Hours' }
    ]
  },
  {
    category: 'Downloader & Tools',
    shortcuts: [
      { keys: ['Ctrl', 'D'], description: 'Quick jump to Bulk Downloader' },
      { keys: ['Esc'], description: 'Close any open modal or preview' }
    ]
  }
]

export const KeyboardShortcutsModal: React.FC<KeyboardShortcutsModalProps> = ({
  isOpen,
  onClose
}) => {
  if (!isOpen) return null

  return (
    <ModalFrame
      label="Keyboard Shortcuts"
      onCancel={onClose}
      dismissOnBackdrop
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in"
    >
      <div
        className="bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl w-full max-w-xl overflow-hidden flex flex-col max-h-[85vh] animate-in zoom-in-95"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-950/60">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-xl bg-purple-500/15 border border-purple-500/30 flex items-center justify-center text-purple-400">
              <Keyboard className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">Keyboard Shortcuts</h3>
              <p className="text-xs text-slate-400">
                Power-user keyboard navigation and quick actions
              </p>
            </div>
          </div>
          <button
            aria-label="Close keyboard shortcuts"
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center transition-all cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Shortcuts List Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {SHORTCUT_GROUPS.map((group) => (
            <div key={group.category} className="space-y-2.5">
              <h4 className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                {group.category}
              </h4>
              <div className="space-y-1.5">
                {group.shortcuts.map((s, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between p-2 rounded-xl bg-slate-800/40 border border-slate-800"
                  >
                    <span className="text-xs text-slate-200">{s.description}</span>
                    <div className="flex items-center space-x-1">
                      {s.keys.map((k, kIdx) => (
                        <kbd
                          key={kIdx}
                          className="px-2 py-1 rounded bg-slate-800 border border-slate-700 text-slate-300 font-mono text-[11px] font-semibold shadow-inner"
                        >
                          {k}
                        </kbd>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-slate-800 bg-slate-950/40 text-center text-[11px] text-slate-400">
          Press{' '}
          <kbd className="font-mono bg-slate-800 px-1.5 py-0.5 rounded border border-slate-700">
            ?
          </kbd>{' '}
          outside a text field to open this list
        </div>
      </div>
    </ModalFrame>
  )
}
