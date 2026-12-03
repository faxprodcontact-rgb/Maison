import { createContext, type ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react'

type Message = { id: number; texte: string; action?: { libelle: string; faire: () => void } }
type Afficher = (texte: string, action?: Message['action']) => void

const ToastContext = createContext<Afficher>(() => {})

export function useToast() {
  return useContext(ToastContext)
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<Message | null>(null)
  const minuteur = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const afficher = useCallback<Afficher>((texte, action) => {
    clearTimeout(minuteur.current)
    setMessage({ id: Date.now(), texte, action })
    minuteur.current = setTimeout(() => setMessage(null), action ? 6000 : 3500)
  }, [])

  useEffect(() => () => clearTimeout(minuteur.current), [])

  return (
    <ToastContext.Provider value={afficher}>
      {children}
      <div
        className="pointer-events-none fixed inset-x-0 z-50 flex justify-center px-4"
        style={{ bottom: 'calc(var(--hauteur-nav) + env(safe-area-inset-bottom) + 6.4rem)' }}
        aria-live="polite"
      >
        {message && (
          <div
            key={message.id}
            className="toast pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-[1.2rem] bg-encre px-4 py-3 text-fond shadow-[0_4px_0_var(--encre-levre),0_14px_28px_-14px_rgb(20_20_60/0.6)]"
          >
            <span className="flex-1 text-[0.95rem] font-bold">{message.texte}</span>
            {message.action && (
              <button
                type="button"
                className="bouton-pilule"
                onClick={() => {
                  message.action?.faire()
                  setMessage(null)
                }}
              >
                {message.action.libelle}
              </button>
            )}
          </div>
        )}
      </div>
    </ToastContext.Provider>
  )
}
