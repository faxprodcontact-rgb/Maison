import { Bell, ChevronDown, Plus } from 'lucide-react'
import { type FormEvent, type ReactNode, useId, useMemo, useState } from 'react'
import { ajouterJours, aujourdhui, depuisISO, jourComplet, majuscule } from '../lib/dates'
import { useFoyer } from '../lib/foyer'
import { table } from '../lib/supabase'
import type { Tache } from '../lib/types'
import { LigneTache, heureCourte } from './Taches'
import { useToast } from './Toast'
import { Liste, Pastille, Section, useTiroir } from './ui'

const HEURES = [
  { valeur: '', libelle: 'Résumé de 8 h' },
  { valeur: '12:00', libelle: '12 h' },
  { valeur: '17:00', libelle: '17 h' },
  { valeur: '19:00', libelle: '19 h' },
]

const JOURS_COURTS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.']

function nomJour(le: string, i: number): string {
  if (i === 0) return "Aujourd'hui"
  if (i === 1) return 'Demain'
  const d = depuisISO(le)
  return `${JOURS_COURTS[d.getDay()]} ${d.getDate()}`
}

const parRappel = (a: Tache, b: Tache) => (a.rappel_a ?? '99').localeCompare(b.rappel_a ?? '99')

/** Un jour sans rien : une ligne discrète plutôt qu'une liste vide */
function RienDePrevu() {
  return (
    <p className="mx-3 rounded-[1.2rem] border-2 border-dashed border-levre px-4 py-3 text-[0.92rem] font-semibold text-encre-2">
      Rien de prévu
    </p>
  )
}

/** Intitulé au-dessus d'un groupe de choix dans les options */
function Intitule({ children }: { children: ReactNode }) {
  return <p className="mt-4 mb-2 flex items-center gap-1.5 text-[0.92rem] font-extrabold text-encre-2">{children}</p>
}

/**
 * Pense-bête : les petites choses à faire un jour précis de la semaine
 * (chercher le pain, passer l'aspirateur en haut…), avec un rappel sur le téléphone.
 */
export function PenseBete({
  taches,
  terminer,
  modifier,
  ajouterLocal,
  recharger,
}: {
  taches: Tache[]
  terminer: (t: Tache) => void
  modifier: (t: Tache) => void
  ajouterLocal: (t: Tache[]) => void
  recharger: () => void
}) {
  const { moi, autre } = useFoyer()
  const toast = useToast()
  const jours = Array.from({ length: 7 }, (_, i) => ajouterJours(aujourdhui(), i))
  const [texte, setTexte] = useState('')
  const [pour, setPour] = useState<string>(autre.cle)
  const [jour, setJour] = useState(jours[1])
  const [heure, setHeure] = useState('')
  const [autreHeure, setAutreHeure] = useState(false)
  const [filtre, setFiltre] = useState<'tout' | 'moi'>('tout')
  // Les options (pour qui, quel jour, rappel) sont repliées : le résumé suffit la plupart du temps
  const [optionsOuvertes, basculerOptions] = useTiroir('pense-bete-options', false)
  const idOptions = useId()

  const visibles = useMemo(
    () => taches.filter((t) => !t.fait_le && (filtre === 'tout' || t.qui === moi.cle || t.qui === null)),
    [taches, filtre, moi.cle],
  )
  const enRetard = visibles.filter((t) => t.echeance && t.echeance < jours[0])
  const parJour = jours.map((j) => visibles.filter((t) => t.echeance === j).sort(parRappel))
  const [duJour, deDemain] = parJour
  const plusTard = jours
    .map((j, i) => ({ jour: j, liste: parJour[i] }))
    .slice(2)
    .filter((d) => d.liste.length > 0)
  const nbPlusTard = plusTard.reduce((s, d) => s + d.liste.length, 0)

  // Ce qui a été coché ces sept derniers jours, pour pouvoir le rouvrir
  const ilYa6Jours = ajouterJours(jours[0], -6)
  const faites = taches
    .filter(
      (t) =>
        t.fait_le &&
        t.echeance &&
        t.fait_le.slice(0, 10) >= ilYa6Jours &&
        (filtre === 'tout' || t.qui === moi.cle || t.qui === null),
    )
    .sort((a, b) => (b.fait_le ?? '').localeCompare(a.fait_le ?? ''))

  const indexJour = jours.indexOf(jour)
  const resume = [
    pour === moi.cle ? 'Pour moi' : pour === autre.cle ? `Pour ${autre.prenom}` : 'Pour nous deux',
    indexJour === 0 || indexJour === 1 ? nomJour(jour, indexJour).toLowerCase() : nomJour(jour, indexJour),
    heure ? `rappel à ${heureCourte(heure)}` : 'résumé de 8 h',
  ].join(', ')

  async function ajouter(e: FormEvent) {
    e.preventDefault()
    // Plusieurs choses d'un coup : « chercher le pain, aspirateur en haut »
    const titres = texte
      .split(/[\n,;]+/)
      .map((x) => x.trim())
      .filter(Boolean)
    if (titres.length === 0) return
    const nouvelles: Tache[] = titres.map((t) => ({
      id: crypto.randomUUID(),
      titre: majuscule(t),
      qui: pour || null,
      echeance: jour,
      repetition: 'aucune',
      intervalle: 1,
      fait_le: null,
      fait_par: null,
      notes: null,
      cree_le: new Date().toISOString(),
      piece: null,
      genre: 'faire',
      rappel_a: heure || null,
      rappel_envoye_le: null,
      cree_par: moi.cle,
    }))
    setTexte('')
    ajouterLocal(nouvelles)
    const { error } = await table('taches').insert(
      nouvelles.map(({ id, titre, qui, echeance, rappel_a, cree_par }) => ({ id, titre, qui, echeance, rappel_a, cree_par })),
    )
    if (error) {
      toast(`Non enregistré : ${error.message}`)
      recharger()
      return
    }
    const qui = pour === moi.cle ? 'pour vous' : pour === autre.cle ? `pour ${autre.prenom}` : 'pour vous deux'
    const quand = jour === jours[0] ? "aujourd'hui" : jour === jours[1] ? 'demain' : jourComplet(jour)
    const rappel = heure ? `, rappel à ${heureCourte(heure)}` : ', dans le résumé de 8 h'
    toast(`${titres.length > 1 ? `${titres.length} choses ajoutées` : 'Ajouté'} ${qui} ${quand}${rappel}.`)
  }

  return (
    <>
      <form onSubmit={ajouter} className="carte mx-3 p-3">
        <div className="flex gap-2">
          <input
            className="champ flex-1"
            value={texte}
            onChange={(e) => setTexte(e.target.value)}
            placeholder="Ex. chercher le pain, aspirateur en haut"
            aria-label="Choses à faire (séparées par des virgules)"
            enterKeyHint="done"
            autoComplete="off"
          />
          <button
            type="submit"
            disabled={!texte.trim()}
            className="grid w-13 shrink-0 place-items-center rounded-[1rem] bg-zone text-sur-zone shadow-[0_3px_0_var(--zone-levre)] transition-transform active:translate-y-0.5 disabled:opacity-45 disabled:active:translate-y-0"
            aria-label="Ajouter au pense-bête"
          >
            <Plus size={25} strokeWidth={2.75} />
          </button>
        </div>

        {/* Replié : une ligne qui dit pour qui, quel jour et quel rappel. Ouvert : tous les choix. */}
        <button
          type="button"
          onClick={basculerOptions}
          aria-expanded={optionsOuvertes}
          aria-controls={idOptions}
          className="mt-2 flex min-h-11 w-full items-center gap-2.5 rounded-[1rem] px-1.5 py-1.5 text-left active:bg-surface-2"
        >
          <Pastille cle={pour || null} taille={22} decoratif />
          <span className="min-w-0 flex-1 truncate text-[0.92rem] font-bold text-encre-2">{resume}</span>
          <span className="flex shrink-0 items-center gap-1.5 text-[0.92rem] font-extrabold">
            Options
            <span className="grid size-7 place-items-center rounded-full bg-surface-2 text-encre-2 shadow-[0_2px_0_var(--levre)]">
              <ChevronDown size={18} strokeWidth={2.75} className={`transition-transform ${optionsOuvertes ? 'rotate-180' : ''}`} />
            </span>
          </span>
        </button>

        <div id={idOptions} hidden={!optionsOuvertes} className="deplier px-1 pb-1">
          <p className="mt-2 text-[0.85rem] font-semibold text-encre-2">Séparez par des virgules pour en ajouter plusieurs.</p>

          <Intitule>Pour qui ?</Intitule>
          <div role="radiogroup" aria-label="Pour qui ?" className="flex flex-wrap gap-2">
            {[
              { cle: autre.cle, libelle: autre.prenom, pastille: autre.cle as string | null },
              { cle: moi.cle, libelle: 'Moi', pastille: moi.cle as string | null },
              { cle: '', libelle: 'Nous deux', pastille: null },
            ].map((o) => (
              <button key={o.libelle} type="button" role="radio" aria-checked={pour === o.cle} className="puce" onClick={() => setPour(o.cle)}>
                <Pastille cle={o.pastille} taille={18} decoratif /> {o.libelle}
              </button>
            ))}
          </div>

          <Intitule>Quel jour ?</Intitule>
          <div role="radiogroup" aria-label="Quel jour ?" className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1.5 [scrollbar-width:none]">
            {jours.map((j, i) => (
              <button
                key={j}
                type="button"
                role="radio"
                aria-checked={jour === j}
                className="puce shrink-0 !px-3"
                onClick={() => setJour(j)}
              >
                {nomJour(j, i)}
              </button>
            ))}
          </div>

          <Intitule>
            <Bell size={15} strokeWidth={2.5} aria-hidden="true" /> Rappel sur le téléphone
          </Intitule>
          <div role="radiogroup" aria-label="Heure du rappel" className="flex flex-wrap gap-1.5">
            {HEURES.map((h) => (
              <button
                key={h.libelle}
                type="button"
                role="radio"
                aria-checked={!autreHeure && heure === h.valeur}
                className="puce !px-3"
                onClick={() => {
                  setAutreHeure(false)
                  setHeure(h.valeur)
                }}
              >
                {h.libelle}
              </button>
            ))}
            <button
              type="button"
              role="radio"
              aria-checked={autreHeure}
              className="puce !px-3"
              onClick={() => {
                setAutreHeure(true)
                if (!heure) setHeure('18:30')
              }}
            >
              Autre heure
            </button>
          </div>
          {autreHeure && (
            <input type="time" className="champ mt-2.5 !w-36" value={heure} onChange={(e) => setHeure(e.target.value)} aria-label="Heure du rappel" />
          )}
        </div>
      </form>

      <div className="flex gap-2 px-5 pt-6">
        <button type="button" className="puce" aria-pressed={filtre === 'tout'} onClick={() => setFiltre('tout')}>
          Tout
        </button>
        <button type="button" className="puce" aria-pressed={filtre === 'moi'} onClick={() => setFiltre('moi')}>
          <Pastille cle={moi.cle} taille={18} decoratif /> Pour moi
        </button>
      </div>

      <div className="mt-6">
        {enRetard.length > 0 && (
          <Section titre="En retard" ton="retard" compte={enRetard.length}>
            <Liste>
              {enRetard.map((t) => (
                <LigneTache key={t.id} tache={t} terminer={terminer} modifier={modifier} />
              ))}
            </Liste>
          </Section>
        )}

        <Section titre={nomJour(jours[0], 0)} compte={duJour.length}>
          {duJour.length === 0 ? (
            <RienDePrevu />
          ) : (
            <Liste>
              {duJour.map((t) => (
                <LigneTache key={t.id} tache={t} terminer={terminer} modifier={modifier} avecPiece />
              ))}
            </Liste>
          )}
        </Section>

        <Section titre={nomJour(jours[1], 1)} compte={deDemain.length}>
          {deDemain.length === 0 ? (
            <RienDePrevu />
          ) : (
            <Liste>
              {deDemain.map((t) => (
                <LigneTache key={t.id} tache={t} terminer={terminer} modifier={modifier} avecPiece />
              ))}
            </Liste>
          )}
        </Section>

        {nbPlusTard > 0 && (
          <Section titre="Plus tard" compte={nbPlusTard} repli={{ id: 'pense-bete-plus-tard', ouvert: true }}>
            <div className="grid gap-4">
              {plusTard.map(({ jour: j, liste }) => (
                <div key={j}>
                  <h3 className="flex items-center gap-2 px-5 pb-2 text-[1rem] text-encre-2">
                    {majuscule(jourComplet(j))}
                    <span className="bulle">{liste.length}</span>
                  </h3>
                  <Liste>
                    {liste.map((t) => (
                      <LigneTache key={t.id} tache={t} terminer={terminer} modifier={modifier} avecPiece />
                    ))}
                  </Liste>
                </div>
              ))}
            </div>
          </Section>
        )}

        {faites.length > 0 && (
          <Section titre="Faites cette semaine" compte={faites.length} repli={{ id: 'pense-bete-faites', ouvert: false }}>
            <Liste>
              {faites.map((t) => (
                <LigneTache key={t.id} tache={t} terminer={terminer} modifier={modifier} avecPiece />
              ))}
            </Liste>
          </Section>
        )}
      </div>
    </>
  )
}
