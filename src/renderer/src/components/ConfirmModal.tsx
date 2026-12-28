import React from 'react'
import { AlertTriangle, X } from 'lucide-react'
import { ModalFrame } from './ModalFrame'

interface ConfirmModalProps {
  isOpen: boolean
  title: string
  message: string
  confirmText?: string
  cancelText?: string
  isDanger?: boolean
  onConfirm: () => void
  onCancel: () => void
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  title,
  message,
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  isDanger = true,
  onConfirm,
  onCancel
}) => {
  if (!isOpen) return null

  return (
    <ModalFrame
      label={title}
      onCancel={onCancel}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-150"
    >
      <div
        className="w-full max-w-md titanium-card-elevated border border-white/[0.12] rounded-2xl shadow-[0_24px_70px_rgba(0,0,0,0.8)] overflow-hidden animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.06] bg-white/[0.02]">
          <div className="flex items-center space-x-2.5">
            <div
              className={`p-1.5 rounded-lg border ${
                isDanger
                  ? 'bg-rose-500/10 text-rose-400 border-rose-500/20'
                  : 'bg-blue-500/10 text-blue-400 border-blue-500/20'
              }`}
            >
              <AlertTriangle className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-semibold text-white tracking-wide">{title}</h3>
          </div>
          <button
            aria-label="Close confirmation"
            onClick={onCancel}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 py-5">
          <p className="text-xs text-slate-300 leading-relaxed font-sans">{message}</p>
        </div>

        <div className="flex items-center justify-end space-x-2.5 px-6 py-3.5 bg-black/40 border-t border-white/[0.06]">
          <button
            type="button"
            data-initial-focus
            onClick={onCancel}
            className="titanium-btn-secondary px-3.5 py-1.5 text-xs font-medium text-slate-300 hover:text-white rounded-xl cursor-pointer"
          >
            {cancelText}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`px-4 py-1.5 text-xs font-semibold rounded-xl transition-all cursor-pointer shadow-sm ${
              isDanger
                ? 'bg-rose-600/90 hover:bg-rose-500 text-white border border-rose-400/30'
                : 'titanium-btn-primary text-white'
            }`}
          >
            {confirmText}
          </button>
        </div>
      </div>
    </ModalFrame>
  )
}
