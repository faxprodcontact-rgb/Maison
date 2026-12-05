import { ChevronDown, type LucideIcon, Plus } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { useFoyer } from '../lib/foyer'

/**
 * Pastille d'une personne, ou des deux quand cle est null.
 * C'est le repère visuel de toute l'app : la couleur de Simon, celle de Romane,
 * et les deux côte à côte pour « nous deux ».
 */
export function Pastille({
  cle,
  taille = 22,
  decoratif = false,
}: {
  cle: string | null | undefined
  taille?: number
  /** À côté d'un prénom écrit en toutes lettres : ignorée par les lecteurs d'écran */
  decoratif?: boolean
}) {
  const { membres, membre } = useFoyer()
  const style = (couleur: string | undefined) => ({
    width: taille,
    height: taille,
    fontSize: taille * 0.5,
    background: couleur ?? 'var(--encre-3)',
    color: texteSur(couleur),
  })
  if (!cle) {
    const [a, b] = membres
    return (
      <span
        className="relative inline-flex shrink-0"
        style={{ width: taille * 1.55, height: taille }}
        {...(decoratif ? { 'aria-hidden': true } : { role: 'img', 'aria-label': 'Nous deux' })}
      >
        <span className="pastille absolute left-0" style={style(a?.couleur)} aria-hidden="true">
          {a?.prenom[0]}
        </span>
        <span className="pastille absolute right-0" style={style(b?.couleur)} aria-hidden="true">
          {b?.prenom[0]}
        </span>
      </span>
    )
  }
  const m = membre(cle)
  return (
    <span
      className="pastille shrink-0"
      style={style(m?.couleur)}
      {...(decoratif ? { 'aria-hidden': true } : { role: 'img', 'aria-label': m?.prenom ?? 'Inconnu' })}
    >
      <span aria-hidden="true">{m?.prenom[0] ?? '?'}</span>
    </span>
  )
}

/** Texte blanc ou foncé selon ce qui se lit le mieux sur la couleur donnée. */
export function texteSur(couleur: string | undefined): string {
  const hex = /^#([0-9a-f]{6})$/i.exec(couleur ?? '')?.[1]
  if (!hex) return '#ffffff'
  const canal = (i: number) => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  const l = 0.2126 * canal(0) + 0.7152 * canal(2) + 0.0722 * canal(4)
  const contrasteBlanc = 1.05 / (l + 0.05)
  const contrasteFonce = (l + 0.05) / 0.0627
  return contrasteBlanc >= contrasteFonce ? '#ffffff' : '#17221e'
}

export function nomPersonne(prenom: string | undefined, cle: string | null) {
  return cle ? (prenom ?? '?') : 'Nous deux'
}

/**
 * L'en-tête d'un onglet, façon Bento : une petite ligne d'info au-dessus, le titre en grand,
 * et à droite un bouton ou une pastille (`apres`). `sousTitre` porte l'information la plus utile
 * de la page (« 5 à faire », « 3 articles »).
 */
export function TitrePage({
  children,
  apres,
  sousTitre,
  avant,
}: {
  children: ReactNode
  apres?: ReactNode
  sousTitre?: ReactNode
  /** Au-dessus du titre, par exemple un lien de retour */
  avant?: ReactNode
  /** Ancien filigrane, gardé pour la compatibilité : il n'est plus affiché */
  icone?: LucideIcon
}) {
  return (
    <header className="px-5 pt-[calc(env(safe-area-inset-top)+1.5rem)] pb-4">
      {avant && <div className="-mt-1 mb-3">{avant}</div>}
      <div className="flex items-end gap-3">
        <div className="min-w-0 flex-1">
          {sousTitre && <p className="mb-0.5 text-[0.88rem] font-medium text-encre-2">{sousTitre}</p>}
          <h1 className="titre-page">{children}</h1>
        </div>
        {apres}
      </div>
    </header>
  )
}

export function BoutonAjouter({ onClick, libelle }: { onClick: () => void; libelle: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={libelle}
      className="fixed right-[max(1rem,calc(50vw-17.5rem+1rem))] z-30 grid size-14 place-items-center rounded-full bg-accent text-sur-zone shadow-[0_10px_24px_-10px_rgb(16_22_58/0.55)] transition-transform active:scale-95"
      style={{ bottom: 'calc(var(--hauteur-nav) + env(safe-area-inset-bottom) + 2rem)' }}
    >
      <Plus size={28} strokeWidth={2.5} />
    </button>
  )
}

/** Un tiroir qui se replie : il garde sur le téléphone l'état ouvert ou fermé choisi. */
export function useTiroir(id: string, ouvertParDefaut = false): [boolean, () => void] {
  const cle = `mervans:tiroir:${id}`
  const [ouvert, setOuvert] = useState(() => {
    const garde = localStorage.getItem(cle)
    return garde === null ? ouvertParDefaut : garde === '1'
  })
  const basculer = () =>
    setOuvert((o) => {
      localStorage.setItem(cle, o ? '0' : '1')
      return !o
    })
  return [ouvert, basculer]
}

type PropsSection = {
  titre: ReactNode
  apres?: ReactNode
  children: ReactNode
  ton?: 'retard' | 'bientot'
  /** Nombre d'éléments, affiché dans une bulle à côté du titre */
  compte?: number
  /** Section repliable : `id` garde l'état sur le téléphone, `ouvert` est l'état de départ */
  repli?: { id: string; ouvert?: boolean }
}

export function Section(props: PropsSection) {
  return props.repli ? <SectionRepliable {...props} repli={props.repli} /> : <SectionFixe {...props} />
}

function couleurTitre(ton: PropsSection['ton']) {
  return ton === 'retard' ? 'text-retard' : 'text-encre'
}

function SectionFixe({ titre, apres, children, ton, compte }: PropsSection) {
  return (
    <section className="mt-6 first:mt-0">
      <div className="flex items-center gap-2 px-5 pb-2.5">
        <h2 className={`flex min-w-0 flex-1 items-center gap-2 text-[1.1rem] ${couleurTitre(ton)}`}>
          {titre}
          {compte !== undefined && compte > 0 && <span className="bulle">{compte}</span>}
        </h2>
        {apres}
      </div>
      {children}
    </section>
  )
}

/**
 * Une partie repliable : une barre en relief qu'on touche pour ouvrir ou fermer,
 * avec le nombre d'éléments et, à droite, un total (`apres`) visible même fermée.
 */
function SectionRepliable({ titre, apres, children, ton, compte, repli }: PropsSection & { repli: { id: string; ouvert?: boolean } }) {
  const [ouvert, basculer] = useTiroir(repli.id, repli.ouvert ?? false)
  return (
    <section className="mt-2.5 first:mt-0 [&+section]:mt-2.5">
      <div className="carte mx-3 flex items-center transition-transform has-[>h2>button:active]:scale-[0.99]">
        <h2 className={`min-w-0 flex-1 text-[1.12rem] ${couleurTitre(ton)}`}>
          <button
            type="button"
            onClick={basculer}
            aria-expanded={ouvert}
            className="flex w-full items-center gap-2 py-3.5 pr-2 pl-4 text-left"
          >
            <span className="min-w-0">{titre}</span>
            {compte !== undefined && compte > 0 && <span className="bulle">{compte}</span>}
          </button>
        </h2>
        {apres && <div className="shrink-0 pl-1">{apres}</div>}
        <button
          type="button"
          onClick={basculer}
          tabIndex={-1}
          aria-hidden="true"
          className="grid h-12 w-11 shrink-0 place-items-center pr-1 text-encre-2"
        >
          <span className={`grid size-8 place-items-center rounded-full ${ouvert ? 'bg-vedette text-[var(--sur-vedette)]' : 'bg-surface-2'}`}>
            <ChevronDown size={19} strokeWidth={2.75} className={`transition-transform ${ouvert ? 'rotate-180' : ''}`} />
          </span>
        </button>
      </div>
      {ouvert && <div className="deplier mt-3 mb-6">{children}</div>}
    </section>
  )
}

/**
 * Un tiroir dans une fiche ou un formulaire : un titre qu'on touche pour déplier la suite.
 * Même allure que les sections repliables des pages, sans leurs marges de page.
 */
export function Tiroir({
  titre,
  compte,
  ouvert,
  basculer,
  className = 'mb-5',
  children,
}: {
  titre: string
  compte?: number
  ouvert: boolean
  basculer: () => void
  className?: string
  children: ReactNode
}) {
  return (
    <div className={className}>
      <h3 className="text-[1.08rem]">
        <button
          type="button"
          onClick={basculer}
          aria-expanded={ouvert}
          className="-mx-2 flex min-h-11 items-center gap-2 rounded-2xl px-2 py-1.5 text-left active:bg-surface-2"
        >
          <span className="min-w-0">{titre}</span>
          {compte !== undefined && compte > 0 && <span className="bulle">{compte}</span>}
          <span className="grid size-7 shrink-0 place-items-center rounded-full bg-surface-2 text-encre-2">
            <ChevronDown size={18} strokeWidth={2.75} className={`transition-transform ${ouvert ? 'rotate-180' : ''}`} />
          </span>
        </button>
      </h3>
      {ouvert && <div className="deplier pt-3 [&>:last-child]:mb-0">{children}</div>}
    </div>
  )
}

export function Liste({ children }: { children: ReactNode }) {
  return <ul className="liste mx-3 overflow-hidden rounded-[var(--rayon)] bg-surface">{children}</ul>
}

type Option<T extends string> = { valeur: T; libelle: ReactNode }

export function Choix<T extends string>({
  options,
  valeur,
  changer,
  etiquette,
}: {
  options: Option<T>[]
  valeur: T
  changer: (v: T) => void
  etiquette: string
}) {
  return (
    <div role="radiogroup" aria-label={etiquette} className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o.valeur}
          type="button"
          role="radio"
          aria-checked={valeur === o.valeur}
          onClick={() => changer(o.valeur)}
          className="puce"
        >
          {o.libelle}
        </button>
      ))}
    </div>
  )
}

/** Les sous-parties d'un onglet (Dépenses, Mensuel…) : une barre en relief, la partie ouverte en couleur. */
export function Onglets<T extends string>({
  options,
  valeur,
  changer,
  etiquette,
}: {
  options: Option<T>[]
  valeur: T
  changer: (v: T) => void
  etiquette: string
}) {
  return (
    <div
      role="radiogroup"
      aria-label={etiquette}
      className="mx-3 mb-3 flex gap-1 overflow-x-auto rounded-[1.25rem] bg-surface p-1 [scrollbar-width:none]"
    >
      {options.map((o) => {
        const actif = valeur === o.valeur
        return (
          <button
            key={o.valeur}
            type="button"
            role="radio"
            aria-checked={actif}
            onClick={() => changer(o.valeur)}
            className={`flex min-h-11 shrink-0 grow items-center justify-center gap-1.5 rounded-[1rem] px-3 py-2 text-[0.92rem] font-semibold whitespace-nowrap transition-colors ${
              actif ? 'bg-vedette text-[var(--sur-vedette)]' : 'text-encre-2'
            }`}
          >
            {o.libelle}
          </button>
        )
      })}
    </div>
  )
}

export function Champ({ etiquette, children, aide }: { etiquette: string; children: ReactNode; aide?: ReactNode }) {
  return (
    <label className="mb-5 block">
      <span className="mb-2 block text-[0.92rem] font-extrabold text-encre-2">{etiquette}</span>
      {children}
      {aide && <span className="mt-1.5 block text-[0.85rem] text-encre-3">{aide}</span>}
    </label>
  )
}

export function Groupe({ etiquette, children }: { etiquette: string; children: ReactNode }) {
  return (
    <fieldset className="mb-5">
      <legend className="mb-2 block text-[0.92rem] font-extrabold text-encre-2">{etiquette}</legend>
      {children}
    </fieldset>
  )
}

export function Vide({ titre, children }: { titre: string; children?: ReactNode }) {
  return (
    <div className="mx-3 rounded-[var(--rayon)] bg-surface px-5 py-7 text-center">
      <p className="font-titre text-[1.25rem] leading-snug font-semibold">{titre}</p>
      {children && <div className="mx-auto mt-2 max-w-[30ch] text-encre-2">{children}</div>}
    </div>
  )
}

export function Chargement() {
  return (
    <div className="px-5 py-10 text-center font-bold text-encre-3" role="status">
      Chargement…
    </div>
  )
}

export function Erreur({ message }: { message: string }) {
  return (
    <div className="carte mx-3 px-4 py-3 font-semibold text-retard" role="alert">
      Impossible de charger les données : {message}
    </div>
  )
}
