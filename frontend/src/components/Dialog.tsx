import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { useUi } from './context'

export function Modal({ title, children, onClose, wide = false }: {
  title: string; children: ReactNode; onClose: () => void; wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const { t } = useUi()
  useEffect(() => {
    const active = document.activeElement instanceof HTMLElement ? document.activeElement : null
    ref.current?.showModal()
    return () => { active?.focus() }
  }, [])
  return <dialog ref={ref} className={'modal' + (wide ? ' modal-wide' : '')} aria-label={title}
    onCancel={event => { event.preventDefault(); onClose() }}
    onClick={event => { if (event.target === event.currentTarget) onClose() }}>
    <div className="modal-content">
      <header className="modal-header">
        <h2>{title}</h2>
        <button type="button" className="icon-button" onClick={onClose} aria-label={t('close')}><X size={20} /></button>
      </header>
      {children}
    </div>
  </dialog>
}
