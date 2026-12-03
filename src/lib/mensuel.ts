import type { LigneMensuelle } from './types'

// Les mois sont au format 'AAAA-MM'. Les montants sont additionnés en centimes pour rester exacts.

/** '2026-12-07' → '2026-12' */
export function moisDe(date: string): string {
  return date.slice(0, 7)
}

/** '2026-12' → '2026-12-01' */
export function premierJour(mois: string): string {
  return `${mois}-01`
}

/** Décale un mois 'AAAA-MM' de n mois. */
export function decalerMois(mois: string, n: number): string {
  const [annee, m] = mois.split('-').map(Number)
  const d = new Date(annee, m - 1 + n, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

/** La ligne compte-t-elle dans ce mois ? */
export function compteDans(ligne: LigneMensuelle, mois: string): boolean {
  const debut = moisDe(ligne.debut)
  if (ligne.frequence === 'ponctuel') return debut === mois
  return debut <= mois && (ligne.fin === null || moisDe(ligne.fin) >= mois)
}

const enCentimes = (montant: number | string) => Math.round(Number(montant) * 100)

export type Bilan = { verse: number; depense: number; reste: number }

/** Ce qui est versé, ce qui part et ce qui reste dans un mois donné. */
export function bilanDuMois(lignes: LigneMensuelle[], mois: string): Bilan {
  let verse = 0
  let depense = 0
  for (const l of lignes) {
    if (!compteDans(l, mois)) continue
    if (l.sens === 'revenu') verse += enCentimes(l.montant)
    else depense += enCentimes(l.montant)
  }
  return { verse: verse / 100, depense: depense / 100, reste: (verse - depense) / 100 }
}

/** Ce qui revient tous les mois (sans les versements ponctuels), pour le mois donné. */
export function bilanRegulier(lignes: LigneMensuelle[], mois: string): Bilan {
  return bilanDuMois(
    lignes.filter((l) => l.frequence === 'mensuel'),
    mois,
  )
}

export type BilanMois = Bilan & { mois: string; cumul: number }

/** Limite de sécurité : une date mal saisie (an 1900) ne doit pas faire tourner la boucle sans fin. */
const MOIS_MAX = 600

/**
 * Mois par mois, du premier mois renseigné jusqu'à `jusqua` inclus, avec le rab cumulé
 * (ce qui a été mis de côté depuis le début, mois en cours compris).
 */
export function historique(lignes: LigneMensuelle[], jusqua: string): BilanMois[] {
  const debuts = lignes.map((l) => moisDe(l.debut)).filter((m) => m <= jusqua)
  if (debuts.length === 0) return []
  let mois = debuts.reduce((a, b) => (a < b ? a : b))
  const resultat: BilanMois[] = []
  let cumul = 0
  while (mois <= jusqua && resultat.length < MOIS_MAX) {
    const b = bilanDuMois(lignes, mois)
    cumul += enCentimes(b.reste)
    resultat.push({ ...b, mois, cumul: cumul / 100 })
    mois = decalerMois(mois, 1)
  }
  return resultat
}

/** Les lignes qui ont été remplacées par une suite (ancien montant) : on ne les montre plus. */
export function remplacees(lignes: LigneMensuelle[]): Set<string> {
  return new Set(lignes.map((l) => l.suite_de).filter((id): id is string => id !== null))
}

/** La ligne et toutes celles dont elle prend la suite (pour tout effacer d'un coup). */
export function chaine(lignes: LigneMensuelle[], ligne: LigneMensuelle): string[] {
  const parId = new Map(lignes.map((l) => [l.id, l]))
  const ids: string[] = []
  let courante: LigneMensuelle | undefined = ligne
  while (courante && !ids.includes(courante.id)) {
    ids.push(courante.id)
    courante = courante.suite_de ? parId.get(courante.suite_de) : undefined
  }
  return ids
}
