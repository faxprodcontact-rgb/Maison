import { Bell, Check, ChevronDown, Repeat, SlidersHorizontal } from 'lucide-react'
import { type FormEvent, useId, useState } from 'react'
import { ajouterJours, aujourdhui, delai, depuisISO, ecartJours, jourRelatif, majuscule, phrase } from '../lib/dates'
import { useFoyer } from '../lib/foyer'
import { table } from '../lib/supabase'
import { prochaineEcheance, texteRepetition } from '../lib/taches'
import { GENRES, PIECES_PLAN, AUTRES_PIECES, genre as genreDe, piece as pieceDe } from '../lib/pieces'
import type { GenreTache, Repetition, Tache } from '../lib/types'
import { useToast } from './Toast'
import { Champ, Choix, Groupe, Pastille } from './ui'

type Appliquer = (id: string, maj: Partial<Tache> | null) => void

/** Cocher une tâche : une tâche répétée revient à sa prochaine date, les autres sont terminées. */
export function useTerminerTache(appliquer: Appliquer, recharger: () => void) {
  const { moi } = useFoyer()
  const toast = useToast()

  return async function terminer(t: Tache) {
    const avant = { echeance: t.echeance, fait_le: t.fait_le, fait_par: t.fait_par }

    if (t.fait_le) {
      // Déjà terminée : on la rouvre
      appliquer(t.id, { fait_le: null, fait_par: null })
      const { error } = await table('taches').update({ fait_le: null, fait_par: null }).eq('id', t.id)
      if (error) {
        toast(`Modification non enregistrée : ${error.message}`)
        recharger()
      }
      return
    }

    const repetee = t.repetition !== 'aucune'
    const prochaine = repetee ? prochaineEcheance(t) : null
    const maj: Partial<Tache> = repetee
      ? { echeance: prochaine, fait_par: moi.cle }
      : { fait_le: new Date().toISOString(), fait_par: moi.cle }
    const idHistorique = crypto.randomUUID()

    appliquer(t.id, maj)
    const [a, b] = await Promise.all([
      table('taches').update(maj).eq('id', t.id),
      table('taches_historique').insert({ id: idHistorique, tache_id: t.id, titre: t.titre, fait_par: moi.cle }),
    ])
    const erreur = a.error ?? b.error
    if (erreur) {
      toast(`Modification non enregistrée : ${erreur.message}`)
      recharger()
      return
    }

    toast(repetee && prochaine ? phrase(`C'est noté. Prochaine fois : ${jourRelatif(prochaine)}`) : 'Tâche terminée.', {
      libelle: 'Annuler',
      faire: async () => {
        appliquer(t.id, avant)
        await Promise.all([
          table('taches').update(avant).eq('id', t.id),
          table('taches_historique').delete().eq('id', idHistorique),
        ])
        recharger()
      },
    })
  }
}

export function LigneTache({
  tache,
  terminer,
  modifier,
  avecPiece = false,
}: {
  tache: Tache
  terminer: (t: Tache) => void
  modifier?: (t: Tache) => void
  avecPiece?: boolean
}) {
  const { membre } = useFoyer()
  const g = genreDe(tache.genre ?? 'faire')
  const p = avecPiece ? pieceDe(tache.piece) : undefined
  const fait = tache.fait_le !== null
  const couleur = tache.qui ? membre(tache.qui)?.couleur : undefined
  const repetition = texteRepetition(tache.repetition, tache.intervalle)

  // L'échéance : en rouge et en gras si elle est passée, en gras si c'est aujourd'hui
  let quand: { texte: string; ton?: string } | null = null
  if (fait && tache.fait_le) {
    const par = membre(tache.fait_par)?.prenom
    quand = { texte: `Fait ${jourRelatif(tache.fait_le.slice(0, 10))}${par ? ` par ${par}` : ''}` }
  } else if (tache.echeance) {
    const ecart = ecartJours(aujourdhui(), tache.echeance)
    if (ecart === -1) quand = { texte: 'Prévu hier', ton: 'font-extrabold text-retard' }
    else if (ecart < 0) quand = { texte: `En retard de ${delai(tache.echeance).replace('il y a ', '')}`, ton: 'font-extrabold text-retard' }
    else quand = { texte: majuscule(jourRelatif(tache.echeance)), ton: ecart === 0 ? 'font-extrabold text-encre' : undefined }
  }
  const details = Boolean(quand || (repetition && !fait) || p || (tache.rappel_a && !fait))

  return (
    <li className="flex items-stretch">
      {/* La case occupe toute la hauteur de la ligne : facile à toucher du pouce */}
      <button
        type="button"
        className="grid w-14 shrink-0 place-items-center"
        onClick={() => terminer(tache)}
        aria-label={fait ? `Rouvrir « ${tache.titre} »` : `Marquer « ${tache.titre} » comme faite`}
      >
        <span className="case" data-coche={fait} style={{ color: fait ? 'var(--ok)' : (couleur ?? 'var(--encre)') }}>
          {fait && <Check size={16} strokeWidth={3.25} />}
        </span>
      </button>
      <button
        type="button"
        className="flex min-h-16 min-w-0 flex-1 items-center gap-3 py-3 pr-4 text-left transition-colors active:bg-surface-2"
        onClick={() => modifier?.(tache)}
        disabled={!modifier}
      >
        <span className="min-w-0 flex-1">
          <span
            className={`flex items-start gap-1.5 text-[1.05rem] leading-snug ${
              fait ? 'font-semibold text-encre-2 line-through decoration-2' : 'font-extrabold'
            }`}
          >
            {tache.genre && tache.genre !== 'faire' && (
              <g.icone size={17} strokeWidth={2.4} className="mt-[0.2rem] shrink-0 text-encre-2" aria-label={g.nom} />
            )}
            <span className="min-w-0 break-words">{tache.titre}</span>
          </span>
          {details && (
            <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[0.87rem] font-semibold text-encre-2">
              {quand && <span className={quand.ton}>{quand.texte}</span>}
              {p && (
                <span className="inline-flex items-center gap-1">
                  <p.icone size={14} strokeWidth={2.4} aria-hidden="true" /> {p.nom}
                </span>
              )}
              {repetition && !fait && (
                <span className="inline-flex items-center gap-1">
                  <Repeat size={14} strokeWidth={2.4} aria-hidden="true" />
                  {repetition}
                </span>
              )}
              {tache.rappel_a && !fait && (
                <span className="inline-flex items-center gap-1">
                  <Bell size={14} strokeWidth={2.4} aria-label="Rappel" />
                  {heureCourte(tache.rappel_a)}
                </span>
              )}
            </span>
          )}
        </span>
        <Pastille cle={tache.qui} taille={24} />
      </button>
    </li>
  )
}

export function heureCourte(h: string | null | undefined): string {
  if (!h) return ''
  const [hh, mm] = h.split(':')
  return mm === '00' ? `${Number(hh)} h` : `${Number(hh)} h ${mm}`
}

function ceWeekEnd(): string {
  const jour = depuisISO(aujourdhui()).getDay()
  if (jour === 0 || jour === 6) return aujourdhui()
  return ajouterJours(aujourdhui(), 6 - jour)
}

const REPETITIONS: { valeur: Repetition; libelle: string; unite: string }[] = [
  { valeur: 'aucune', libelle: 'Jamais', unite: '' },
  { valeur: 'jour', libelle: 'Chaque jour', unite: 'jours' },
  { valeur: 'semaine', libelle: 'Chaque semaine', unite: 'semaines' },
  { valeur: 'mois', libelle: 'Chaque mois', unite: 'mois' },
  { valeur: 'annee', libelle: 'Chaque année', unite: 'ans' },
]

export function FormulaireTache({
  tache,
  fini,
  appliquer,
  recharger,
}: {
  tache: Partial<Tache>
  fini: () => void
  appliquer: Appliquer
  recharger: () => void
}) {
  const { membres, moi } = useFoyer()
  const toast = useToast()
  const [titre, setTitre] = useState(tache.titre ?? '')
  const [rappel, setRappel] = useState(tache.rappel_a?.slice(0, 5) ?? '')
  const [qui, setQui] = useState<string>(tache.qui ?? '')
  const [echeance, setEcheance] = useState<string>(tache.id ? (tache.echeance ?? '') : (tache.echeance ?? aujourdhui()))
  const [repetition, setRepetition] = useState<Repetition>(tache.repetition ?? 'aucune')
  const [intervalle, setIntervalle] = useState(String(tache.intervalle ?? 1))
  const [notes, setNotes] = useState(tache.notes ?? '')
  const [pieceChoisie, setPiece] = useState(tache.piece ?? '')
  const [genre, setGenre] = useState<GenreTache>(tache.genre ?? 'faire')
  const existante = Boolean(tache.id)
  // Les options secondaires sont repliées, sauf si la tâche en a déjà une de remplie
  const [plusOuvert, setPlusOuvert] = useState(() =>
    Boolean(tache.rappel_a || (tache.repetition && tache.repetition !== 'aucune') || tache.notes || (tache.genre && tache.genre !== 'faire') || tache.piece),
  )
  const idPlus = useId()

  const raccourcis = [
    { libelle: "Aujourd'hui", date: aujourdhui() },
    { libelle: 'Demain', date: ajouterJours(aujourdhui(), 1) },
    { libelle: 'Ce week-end', date: ceWeekEnd() },
    { libelle: 'Sans date', date: '' },
  ]

  async function enregistrer(e: FormEvent) {
    e.preventDefault()
    if (!titre.trim()) return
    const n = Math.min(365, Math.max(1, Number.parseInt(intervalle, 10) || 1))
    const donnees = {
      titre: majuscule(titre.trim()),
      qui: qui || null,
      echeance: echeance || (repetition !== 'aucune' ? aujourdhui() : null),
      repetition,
      intervalle: n,
      notes: notes.trim() || null,
      piece: pieceChoisie || null,
      genre,
      rappel_a: rappel && (echeance || repetition !== 'aucune') ? rappel : null,
    }
    fini()
    if (existante && tache.id) {
      appliquer(tache.id, donnees)
      const { error } = await table('taches').update(donnees).eq('id', tache.id)
      if (error) {
        toast(`Modification non enregistrée : ${error.message}`)
        recharger()
      }
    } else {
      const { error } = await table('taches').insert({ ...donnees, cree_par: moi.cle })
      if (error) toast(`Tâche non enregistrée : ${error.message}`)
      else toast('Tâche ajoutée.')
      recharger()
    }
  }

  async function supprimer() {
    if (!tache.id) return
    fini()
    appliquer(tache.id, null)
    const { error } = await table('taches').delete().eq('id', tache.id)
    if (error) toast(`Suppression impossible : ${error.message}`)
    else toast('Tâche supprimée.')
    recharger()
  }

  const unite = REPETITIONS.find((r) => r.valeur === repetition)?.unite
  // Ce qui est choisi dans les options, lisible même quand elles sont repliées
  const resumeOptions = [
    texteRepetition(repetition, Number.parseInt(intervalle, 10) || 1),
    rappel && `rappel à ${heureCourte(rappel)}`,
    genre !== 'faire' && genreDe(genre).nom.toLowerCase(),
    pieceChoisie && pieceDe(pieceChoisie)?.nom,
    notes.trim() && 'notes',
  ]
    .filter(Boolean)
    .join(', ')

  return (
    <form onSubmit={enregistrer}>
      <Champ etiquette="Tâche">
        <input
          className="champ"
          value={titre}
          onChange={(e) => setTitre(e.target.value)}
          placeholder="Ex. Sortir les poubelles"
          required
          autoFocus={!existante}
        />
      </Champ>

      <Groupe etiquette="Qui s'en occupe ?">
        <Choix
          etiquette="Qui s'en occupe ?"
          valeur={qui}
          changer={setQui}
          options={[
            { valeur: '', libelle: <><Pastille cle={null} taille={18} decoratif /> Nous deux</> },
            ...membres.map((m) => ({ valeur: m.cle, libelle: <><Pastille cle={m.cle} taille={18} decoratif /> {m.prenom}</> })),
          ]}
        />
      </Groupe>

      <Groupe etiquette="Quand ?">
        <div className="mb-2.5 flex flex-wrap gap-2">
          {raccourcis.map((r) => (
            <button
              key={r.libelle}
              type="button"
              className="puce"
              aria-pressed={echeance === r.date}
              onClick={() => setEcheance(r.date)}
            >
              {r.libelle}
            </button>
          ))}
        </div>
        <input
          type="date"
          className="champ"
          value={echeance}
          onChange={(e) => setEcheance(e.target.value)}
          aria-label="Date"
        />
      </Groupe>

      <button
        type="button"
        onClick={() => setPlusOuvert((o) => !o)}
        aria-expanded={plusOuvert}
        aria-controls={idPlus}
        className="mb-5 flex w-full items-center gap-3 rounded-[1.1rem] bg-surface-2 px-3 py-2.5 text-left shadow-[0_3px_0_var(--levre)] transition-transform active:translate-y-0.5"
      >
        <span className="grid size-10 shrink-0 place-items-center rounded-[0.9rem] bg-zone-doux text-encre" aria-hidden="true">
          <SlidersHorizontal size={19} strokeWidth={2.4} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-extrabold">Plus d'options</span>
          <span className="block truncate text-[0.87rem] font-semibold text-encre-2">
            {resumeOptions ? majuscule(resumeOptions) : 'Rappel, répétition, genre, pièce, notes'}
          </span>
        </span>
        <ChevronDown size={20} strokeWidth={2.75} className={`shrink-0 text-encre-2 transition-transform ${plusOuvert ? 'rotate-180' : ''}`} />
      </button>

      <div id={idPlus} hidden={!plusOuvert} className="deplier">
        <Champ etiquette="Rappel sur le téléphone (facultatif)" aide="Le jour de l'échéance, à cette heure-là.">
          <span className="flex items-center gap-3">
            <input type="time" className="champ !w-36" value={rappel} onChange={(e) => setRappel(e.target.value)} disabled={!echeance && repetition === 'aucune'} />
            {rappel && (
              <button type="button" className="text-[0.92rem] font-bold text-encre-2 underline underline-offset-4" onClick={() => setRappel('')}>
                Pas de rappel
              </button>
            )}
          </span>
        </Champ>

        <Groupe etiquette="Revient">
          <Choix
            etiquette="Revient"
            valeur={repetition}
            changer={setRepetition}
            options={REPETITIONS.map((r) => ({ valeur: r.valeur, libelle: r.libelle }))}
          />
          {repetition !== 'aucune' && (
            <label className="mt-3 flex items-center gap-3 text-encre-2">
              Tous les
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={365}
                className="champ nombre !w-20 text-center"
                value={intervalle}
                onChange={(e) => setIntervalle(e.target.value)}
              />
              {unite}
            </label>
          )}
        </Groupe>

        <Groupe etiquette="Genre">
          <div className="flex flex-wrap gap-2">
            {GENRES.map((gr) => (
              <button key={gr.cle} type="button" className="puce" aria-pressed={genre === gr.cle} onClick={() => setGenre(gr.cle)}>
                <gr.icone size={16} />
                {gr.nom}
              </button>
            ))}
          </div>
        </Groupe>

        <Groupe etiquette="Pièce">
          <div className="flex flex-wrap gap-2">
            {[...PIECES_PLAN, ...AUTRES_PIECES].map((pi) => (
              <button
                key={pi.cle}
                type="button"
                className="puce"
                aria-pressed={pieceChoisie === pi.cle}
                onClick={() => setPiece(pieceChoisie === pi.cle ? '' : pi.cle)}
              >
                <pi.icone size={16} />
                {pi.nom}
              </button>
            ))}
          </div>
        </Groupe>

        <Champ etiquette="Notes">
          <textarea className="champ min-h-20" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Champ>
      </div>

      <div className="mt-2 flex gap-3">
        {existante && (
          <button type="button" className="bouton bouton-secondaire bouton-danger" onClick={() => void supprimer()}>
            Supprimer
          </button>
        )}
        <button type="submit" className="bouton bouton-principal flex-1">
          {existante ? 'Enregistrer' : 'Ajouter la tâche'}
        </button>
      </div>
    </form>
  )
}
