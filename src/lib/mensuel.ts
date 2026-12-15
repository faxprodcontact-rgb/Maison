import type { EnAttente, LigneMensuelle, ReleveCompte } from './types'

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

/** Décale une date 'AAAA-MM-JJ' de n jours. */
function decalerJours(date: string, n: number): string {
  const [annee, m, j] = date.split('-').map(Number)
  const d = new Date(annee, m - 1, j + n)
  return `${decalerMois(`${d.getFullYear()}-${d.getMonth() + 1}`, 0)}-${String(d.getDate()).padStart(2, '0')}`
}

/** Le premier jour après `date` qui n'est ni un samedi ni un dimanche : la banque ne prélève pas le week-end. */
export function prochainJourOuvre(date: string): string {
  const [annee, m, j] = date.split('-').map(Number)
  const semaine = new Date(annee, m - 1, j).getDay()
  return decalerJours(date, semaine === 5 ? 3 : semaine === 6 ? 2 : 1)
}

/** Ce qu'il faut d'un relevé pour calculer la suite (un relevé d'avant « en attente » n'en a pas). */
type Releve = Pick<ReleveCompte, 'solde' | 'le'> & Partial<Pick<ReleveCompte, 'cree_le' | 'en_attente'>>

/**
 * La ligne d'un mouvement en attente et sa date prévue, telles qu'elles sont aujourd'hui : si le montant a changé
 * depuis, c'est la suite de la ligne qui compte. null si la ligne a été effacée ou arrêtée avant ce mois.
 */
function retrouver(lignes: LigneMensuelle[], attente: EnAttente): { ligne: LigneMensuelle; prevu: string } | null {
  const mois = moisDe(attente.le)
  const vues = new Set<string>()
  let ligne = lignes.find((l) => l.id === attente.ligne)
  while (ligne && !compteDans(ligne, mois) && !vues.has(ligne.id)) {
    const id: string = ligne.id
    vues.add(id)
    ligne = lignes.find((l) => l.suite_de === id)
  }
  if (!ligne || !compteDans(ligne, mois)) return null
  return { ligne, prevu: ligne.frequence === 'ponctuel' ? ligne.debut : dateDansLeMois(mois, ligne.jour ?? 1) }
}

/**
 * Les mouvements depuis un relevé, jusqu'à `jusqua` inclus : ceux qui étaient en attente ce jour-là,
 * comptés le jour ouvré suivant, puis ceux prévus après. `prevu` garde la date d'origine.
 */
export function mouvementsDepuis(
  lignes: LigneMensuelle[],
  releve: Releve,
  jusqua: string,
): (Mouvement & { prevu: string })[] {
  const le = prochainJourOuvre(releve.le)
  const enAttente = (le <= jusqua ? (releve.en_attente ?? []) : []).flatMap((a) => {
    const trouve = retrouver(lignes, a)
    // Déplacé après le relevé entre-temps : il est déjà compté à sa nouvelle date
    if (!trouve || trouve.prevu > releve.le) return []
    return [{ ...trouve, le, montant: (trouve.ligne.sens === 'revenu' ? 1 : -1) * Number(trouve.ligne.montant) }]
  })
  const prevus = mouvements(lignes, releve.le, jusqua, releve.cree_le).map((m) => ({ ...m, prevu: m.le }))
  return [...enAttente, ...prevus].sort((a, b) => a.le.localeCompare(b.le))
}

/** Le solde du compte au jour `date` : le relevé, plus ce qui est arrivé et moins ce qui est parti depuis. */
export function soldeAu(lignes: LigneMensuelle[], releve: Releve, date: string): number {
  const total = mouvementsDepuis(lignes, releve, date).reduce((s, m) => s + enCentimes(m.montant), enCentimes(releve.solde))
  return total / 100
}

/** Un mouvement plus ancien que ça est forcément passé (sauf s'il a été noté en attente). */
const JOURS_A_VERIFIER = 10

export type AVerifier = {
  ligne: LigneMensuelle
  prevu: string
  montant: number
  /** Réponse proposée : passé à la banque, ou encore en attente */
  passe: boolean
  /** Déjà compris dans le solde calculé par l'app depuis le dernier relevé */
  compte: boolean
}

/**
 * Au moment de saisir le solde : les mouvements prévus ces derniers jours, à confirmer un par un. La banque les décale
 * souvent (week-end, jour férié) ; sans ça, l'app croit passé tout ce qui était prévu avant la saisie.
 */
export function aVerifier(lignes: LigneMensuelle[], releve: Releve | null, auj: string): AVerifier[] {
  const cle = (id: string, prevu: string) => `${id} ${prevu}`
  const comptes = new Set(releve ? mouvementsDepuis(lignes, releve, auj).map((m) => cle(m.ligne.id, m.prevu)) : [])
  const resultat = new Map<string, AVerifier>()
  for (const m of mouvements(lignes, decalerJours(auj, -JOURS_A_VERIFIER - 1), auj)) {
    const k = cle(m.ligne.id, m.le)
    resultat.set(k, { ligne: m.ligne, prevu: m.le, montant: m.montant, passe: true, compte: comptes.has(k) })
  }
  for (const a of releve?.en_attente ?? []) {
    const trouve = retrouver(lignes, a)
    if (!trouve || trouve.prevu > auj) continue
    const k = cle(trouve.ligne.id, trouve.prevu)
    resultat.set(k, {
      ...trouve,
      montant: (trouve.ligne.sens === 'revenu' ? 1 : -1) * Number(trouve.ligne.montant),
      passe: comptes.has(k),
      compte: comptes.has(k),
    })
  }
  return [...resultat.values()].sort((a, b) => b.prevu.localeCompare(a.prevu))
}

/** Le solde que la banque devrait afficher, d'après l'app, si les mouvements non cochés ne sont pas encore passés. */
export function soldeAttendu(calcule: number, liste: AVerifier[], passes: (v: AVerifier) => boolean): number {
  const total = liste
    .filter((v) => v.compte && !passes(v))
    .reduce((s, v) => s - enCentimes(v.montant), enCentimes(calcule))
  return total / 100
}
