import { X } from 'lucide-react'
import { type ReactNode, useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'

type Props = {
  ouvert: boolean
  fermer: () => void
  titre: string
  children: ReactNode
}

/** Panneau qui monte du bas de l'écran, pour les formulaires. */
export function Sheet({ ouvert, fermer, titre, children }: Props) {
  const idTitre = useId()
  const panneau = useRef<HTMLDivElement>(null)
  const fermerRef = useRef(fermer)
  fermerRef.current = fermer

  useEffect(() => {
    if (!ouvert) return
    const precedent = document.activeElement as HTMLElement | null
    const touche = (e: KeyboardEvent) => {
      if (e.key === 'Escape') fermerRef.current()
    }
    document.addEventListener('keydown', touche)
    document.body.style.overflow = 'hidden'
    panneau.current?.focus()
    return () => {
      document.removeEventListener('keydown', touche)
      document.body.style.overflow = ''
      precedent?.focus?.()
    }
  }, [ouvert])

  if (!ouvert) return null

  return createPortal(
    <div className="fixed inset-0 z-40 flex items-end justify-center">
      <div className="voile absolute inset-0 bg-[rgb(16_17_40/0.5)]" onClick={fermer} aria-hidden="true" />
      <div
        ref={panneau}
        role="dialog"
        aria-modal="true"
        aria-labelledby={idTitre}
        tabIndex={-1}
        className="panneau relative flex max-h-[92dvh] w-full max-w-xl flex-col rounded-t-[2rem] bg-surface shadow-[0_-6px_0_var(--zone)] outline-none [touch-action:pan-y_pinch-zoom]"
      >
        <span className="mx-auto mt-2.5 h-1.5 w-11 rounded-full bg-surface-2" aria-hidden="true" />
        <div className="flex items-center gap-3 px-5 pt-3 pb-2">
          <h2 id={idTitre} className="flex-1 text-[1.6rem] leading-tight font-extrabold">
            {titre}
          </h2>
          <button
            type="button"
            onClick={fermer}
            className="-mr-1 grid size-10 place-items-center rounded-full bg-surface-2 text-encre-2 shadow-[0_3px_0_var(--levre)] active:translate-y-0.5"
            aria-label="Fermer"
          >
            <X size={20} strokeWidth={2.75} />
          </button>
        </div>
        {/* Le panneau ne défile que de haut en bas, jamais sur le côté */}
        <div className="overflow-x-hidden overflow-y-auto overscroll-contain px-5 pt-2 pb-[calc(env(safe-area-inset-bottom)+1.25rem)]">
          {children}
        </div>
      </div>
    </div>,
    document.body,
  )
}
