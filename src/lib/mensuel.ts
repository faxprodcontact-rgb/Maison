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

export type PartVersement = {
  cle: string
  /** Ses abonnements, plus sa part de ceux payés à deux */
  charges: number
  /** Ce qu'il devrait verser chaque mois, marge comprise, arrondi à l'euro supérieur */
  recommande: number
  /** Ce qu'il verse aujourd'hui chaque mois (sa part des versements à deux comprise) */
  actuel: number
}

/**
 * Combien chacun devrait mettre sur le compte chaque mois pour couvrir les abonnements du mois :
 * ses propres abonnements, sa part de ceux payés à deux, et sa part de la marge (partagée à parts égales).
 */
export function recommandation(lignes: LigneMensuelle[], mois: string, cles: string[], marge: number) {
  const n = Math.max(1, cles.length)
  const enCours = lignes.filter((l) => l.frequence === 'mensuel' && compteDans(l, mois))
  const somme = (sens: LigneMensuelle['sens'], qui: string | null) =>
    enCours.filter((l) => l.sens === sens && (l.qui ?? null) === qui).reduce((s, l) => s + enCentimes(l.montant), 0)
  // Une ligne au nom de quelqu'un qui n'est plus dans le foyer compte comme « à deux »
  const communs = (sens: LigneMensuelle['sens']) =>
    enCours
      .filter((l) => l.sens === sens && (l.qui === null || !cles.includes(l.qui)))
      .reduce((s, l) => s + enCentimes(l.montant), 0)
  const chargesCommunes = communs('depense')
  const versementsCommuns = communs('revenu')
  const margeCentimes = Math.max(0, enCentimes(marge))
  const parts: PartVersement[] = cles.map((cle) => {
    const charges = somme('depense', cle) + chargesCommunes / n
    return {
      cle,
      charges: Math.round(charges) / 100,
      recommande: Math.ceil((charges + margeCentimes / n) / 100 - 1e-9),
      actuel: Math.round(somme('revenu', cle) + versementsCommuns / n) / 100,
    }
  })
  const totalCharges = enCours.filter((l) => l.sens === 'depense').reduce((s, l) => s + enCentimes(l.montant), 0)
  const totalRecommande = parts.reduce((s, p) => s + p.recommande * 100, 0)
  return {
    parts,
    totalCharges: totalCharges / 100,
    totalRecommande: totalRecommande / 100,
    /** Ce qui reste chaque mois avec ces versements, et sur un an */
    resteParMois: (totalRecommande - totalCharges) / 100,
    resteParAn: ((totalRecommande - totalCharges) * 12) / 100,
  }
}

/** Le jour `jour` du mois 'AAAA-MM', ramené au dernier jour du mois s'il est trop court : 'AAAA-MM-JJ'. */
export function dateDansLeMois(mois: string, jour: number): string {
  const [annee, m] = mois.split('-').map(Number)
  const dernier = new Date(annee, m, 0).getDate()
  return `${mois}-${String(Math.min(Math.max(1, jour), dernier)).padStart(2, '0')}`
}

export type Mouvement = { ligne: LigneMensuelle; le: string; montant: number }

/**
 * Les mouvements sur le compte datés après `apres` et jusqu'à `jusqua` inclus (dates 'AAAA-MM-JJ'),
 * dans l'ordre : chaque mois d'un abonnement ou d'un versement mensuel à son jour, et les lignes ponctuelles
 * à leur date. Le montant est positif pour un versement, négatif pour une dépense.
 * Avec `saisiApres` (l'heure où le solde a été saisi), une ligne ponctuelle datée du jour `apres` compte
 * aussi si elle a été notée après : le plein d'essence fait l'après-midi, après la mise à jour du matin.
 */
export function mouvements(lignes: LigneMensuelle[], apres: string, jusqua: string, saisiApres?: string): Mouvement[] {
  const resultat: Mouvement[] = []
  for (const l of lignes) {
    const montant = (l.sens === 'revenu' ? 1 : -1) * Number(l.montant)
    if (l.frequence === 'ponctuel') {
      const apresLeReleve =
        l.debut > apres || (saisiApres !== undefined && l.debut === apres && Date.parse(l.cree_le) > Date.parse(saisiApres))
      if (apresLeReleve && l.debut <= jusqua) resultat.push({ ligne: l, le: l.debut, montant })
      continue
    }
    let mois = moisDe(l.debut) > moisDe(apres) ? moisDe(l.debut) : moisDe(apres)
    for (let i = 0; mois <= moisDe(jusqua) && i < MOIS_MAX; i++, mois = decalerMois(mois, 1)) {
      if (!compteDans(l, mois)) continue
      const le = dateDansLeMois(mois, l.jour ?? 1)
      if (le > apres && le <= jusqua) resultat.push({ ligne: l, le, montant })
    }
  }
  return resultat.sort((a, b) => a.le.localeCompare(b.le))
}

/** Le solde du compte au jour `date` : le relevé, plus ce qui est arrivé et moins ce qui est parti depuis. */
export function soldeAu(
  lignes: LigneMensuelle[],
  releve: { solde: number | string; le: string; cree_le?: string },
  date: string,
): number {
  const total = mouvements(lignes, releve.le, date, releve.cree_le).reduce(
    (s, m) => s + enCentimes(m.montant),
    enCentimes(releve.solde),
  )
  return total / 100
}
