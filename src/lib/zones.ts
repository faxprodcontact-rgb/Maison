import { CalendarDays, House, ListChecks, type LucideIcon, ShoppingBasket, Wallet, Wrench } from 'lucide-react'

/** La couleur de chaque onglet : elle teinte la bannière, les boutons et la barre du bas. */
export type Zone = 'soleil' | 'pomme' | 'lagon' | 'framboise' | 'lilas' | 'abricot'

export type Onglet = { vers: string; libelle: string; icone: LucideIcon; zone: Zone }

export const ONGLETS: Onglet[] = [
  { vers: '/', libelle: 'Accueil', icone: House, zone: 'soleil' },
  { vers: '/courses', libelle: 'Courses', icone: ShoppingBasket, zone: 'pomme' },
  { vers: '/taches', libelle: 'Tâches', icone: ListChecks, zone: 'lagon' },
  { vers: '/agenda', libelle: 'Agenda', icone: CalendarDays, zone: 'framboise' },
  { vers: '/budget', libelle: 'Budget', icone: Wallet, zone: 'lilas' },
  { vers: '/entretien', libelle: 'Entretien', icone: Wrench, zone: 'abricot' },
]

/** L'onglet d'une adresse (« /reglages » et les autres pages prennent la couleur de l'accueil). */
export function ongletDe(chemin: string): Onglet {
  return ONGLETS.find((o) => o.vers !== '/' && chemin.startsWith(o.vers)) ?? ONGLETS[0]
}
