import React, { useState, useEffect, useRef } from 'react'
import { Search, ArrowRight } from 'lucide-react'
import { ModalFrame } from './ModalFrame'

export interface CommandItem {
  id: string
  title: string
  subtitle?: string
  category: 'Navigation' | 'Queue Automation' | 'Tools & Maintenance' | 'Preferences'
  icon: React.ComponentType<{ className?: string }>
  shortcut?: string
  action: () => void
}

interface CommandPaletteModalProps {
  isOpen: boolean
  onClose: () => void
  commands: CommandItem[]
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  isOpen,
  onClose,
  commands
}) => {
  const [query, setQuery] = useState('')
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [prevIsOpen, setPrevIsOpen] = useState(isOpen)
  if (isOpen !== prevIsOpen) {
    setPrevIsOpen(isOpen)
    if (isOpen) {
      setQuery('')
      setSelectedIndex(0)
    }
  }
  const listRef = useRef<HTMLDivElement>(null)

  const matches = commands.filter((cmd) => {
    if (!query.trim()) return true
    const q = query.toLowerCase()
    return (
      cmd.title.toLowerCase().includes(q) ||
      cmd.category.toLowerCase().includes(q) ||
      cmd.subtitle?.toLowerCase().includes(q)
    )
  })
  const categories = Array.from(new Set(matches.map((c) => c.category)))
  const filteredCommands = categories.flatMap((category) =>
    matches.filter((c) => c.category === category)
  )
  const activeIndex = selectedIndex < filteredCommands.length ? selectedIndex : 0

  // Scroll active item into view
  useEffect(() => {
    if (listRef.current) {
      const activeEl = listRef.current.querySelector('[data-active="true"]') as HTMLElement
      if (activeEl) {
        activeEl.scrollIntoView({ block: 'nearest' })
      }
    }
  }, [activeIndex, query, isOpen])

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!filteredCommands.length || e.nativeEvent.isComposing) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setSelectedIndex((activeIndex + 1) % filteredCommands.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setSelectedIndex((activeIndex + filteredCommands.length - 1) % filteredCommands.length)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const selected = filteredCommands[activeIndex]
      if (selected) {
        selected.action()
        onClose()
      }
    }
  }

  if (!isOpen) return null

  let runningIndex = -1

  return (
    <ModalFrame
      label="Command Palette"
      onCancel={onClose}
      dismissOnBackdrop
      className="fixed inset-0 z-50 flex items-start justify-center pt-20 p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in"
    >
      <div
        className="bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[75vh] animate-in zoom-in-95"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Input Bar */}
        <div className="flex items-center px-4 py-3.5 border-b border-slate-800 bg-slate-950/60">
          <Search className="w-5 h-5 text-slate-400 shrink-0 mr-3" />
          <input
            data-initial-focus
            aria-label="Search commands"
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setSelectedIndex(0)
            }}
            onKeyDown={handleKeyDown}
            placeholder="Type a command or search actions... (e.g. Queue, Interleave, Peak Hours)"
            className="w-full bg-transparent border-none text-sm text-white placeholder-slate-500 focus:outline-none"
          />
          <span className="px-2 py-0.5 rounded-md bg-slate-800 border border-slate-700 text-[10px] font-mono text-slate-400 shrink-0 ml-2">
            ESC
          </span>
        </div>

        {/* Command List Body */}
        <div ref={listRef} className="flex-1 overflow-y-auto p-2 space-y-4">
          {filteredCommands.length === 0 ? (
            <div className="py-12 text-center text-slate-500 text-xs">
              No matching commands found for &ldquo;{query}&rdquo;
            </div>
          ) : (
            categories.map((cat) => {
              const catCommands = filteredCommands.filter((c) => c.category === cat)
              return (
                <div key={cat} className="space-y-1">
                  <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {cat}
                  </div>
                  {catCommands.map((cmd) => {
                    const index = ++runningIndex
                    const isSelected = index === activeIndex
                    const Icon = cmd.icon

                    return (
                      <div
                        key={cmd.id}
                        data-active={isSelected}
                        onClick={() => {
                          cmd.action()
                          onClose()
                        }}
                        onMouseMove={() => setSelectedIndex(index)}
                        className={`flex items-center justify-between px-3 py-2.5 rounded-xl cursor-pointer transition-all ${
                          isSelected
                            ? 'bg-blue-600 text-white shadow-md'
                            : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                        }`}
                      >
                        <div className="flex items-center space-x-3 truncate">
                          <div
                            className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                              isSelected ? 'bg-white/20 text-white' : 'bg-slate-800 text-slate-400'
                            }`}
                          >
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="truncate">
                            <span className="text-xs font-medium block truncate">{cmd.title}</span>
                            {cmd.subtitle && (
                              <span
                                className={`text-[10px] block truncate ${
                                  isSelected ? 'text-blue-100' : 'text-slate-500'
                                }`}
                              >
                                {cmd.subtitle}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center space-x-2 shrink-0 ml-3">
                          {cmd.shortcut && (
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-mono ${
                                isSelected
                                  ? 'bg-blue-700 text-blue-100'
                                  : 'bg-slate-800 text-slate-400 border border-slate-700'
                              }`}
                            >
                              {cmd.shortcut}
                            </span>
                          )}
                          <ArrowRight
                            className={`w-3.5 h-3.5 ${
                              isSelected ? 'opacity-100' : 'opacity-0'
                            } transition-opacity`}
                          />
                        </div>
                      </div>
                    )
                  })}
                </div>
              )
            })
          )}
        </div>

        {/* Footer Shortcut Hints */}
        <div className="flex items-center justify-between px-4 py-2 border-t border-slate-800 bg-slate-950/40 text-[11px] text-slate-400">
          <div className="flex items-center space-x-3">
            <span>
              <kbd className="font-mono bg-slate-800 px-1.5 py-0.5 rounded border border-slate-700">
                ↑
              </kbd>{' '}
              <kbd className="font-mono bg-slate-800 px-1.5 py-0.5 rounded border border-slate-700">
                ↓
              </kbd>{' '}
              Navigate
            </span>
            <span>
              <kbd className="font-mono bg-slate-800 px-1.5 py-0.5 rounded border border-slate-700">
                ↵
              </kbd>{' '}
              Select
            </span>
          </div>
          <span>
            Press{' '}
            <kbd className="font-mono bg-slate-800 px-1.5 py-0.5 rounded border border-slate-700">
              Ctrl+K
            </kbd>{' '}
            anytime
          </span>
        </div>
      </div>
    </ModalFrame>
  )
}
