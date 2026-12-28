import { useLayoutEffect, useRef, type ReactNode } from 'react'

type Props = {
  label: string
  onCancel: () => void
  children: ReactNode
  className: string
  dismissOnBackdrop?: boolean
}

export function ModalFrame({ label, onCancel, children, className, dismissOnBackdrop }: Props) {
  const frame = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const node = frame.current!
    const previous = document.activeElement
    const initial = node.querySelector<HTMLElement>('[data-initial-focus]') ?? node
    initial.focus({ preventScroll: true })
    return () => {
      if (previous instanceof HTMLElement && previous.isConnected)
        previous.focus({ preventScroll: true })
    }
  }, [])
  useLayoutEffect(() => {
    const handleKey = (event: KeyboardEvent): void => {
      if (event.defaultPrevented || event.isComposing) return
      if (event.key === 'Escape') {
        event.preventDefault()
        onCancel()
      }
      if (event.key !== 'Tab') return
      const node = frame.current!
      const controls = Array.from(
        node.querySelectorAll<HTMLElement>(
          'button,input,select,textarea,video[controls],a[href],[tabindex]'
        )
      ).filter((el) => el.tabIndex >= 0 && !el.matches(':disabled') && el.getClientRects().length)
      const first = controls[0] ?? node
      const last = controls.at(-1) ?? node
      const current = document.activeElement
      if (
        current === node ||
        !node.contains(current) ||
        current === (event.shiftKey ? first : last)
      ) {
        event.preventDefault()
        const next = event.shiftKey ? last : first
        next.focus()
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [onCancel])
  return (
    <div
      ref={frame}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      tabIndex={-1}
      className={className}
      onClick={(event) => {
        if (dismissOnBackdrop && event.target === event.currentTarget) onCancel()
      }}
    >
      {children}
    </div>
  )
}
