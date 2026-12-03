import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { CarteEvenement, FormulaireEvenement, PuceType, QuestionsEnAttente } from '../components/Agenda'
import { Sheet } from '../components/Sheet'
import { BoutonAjouter, Chargement, Erreur, Onglets, Section, TitrePage } from '../components/ui'
import { type Occurrence, TYPES, heureCourte, occurrences, titreOccurrence, typeInfo } from '../lib/agenda'
import {
  ajouterJours,
  aujourdhui,
  debutMois,
  depuisISO,
  finMois,
  jourComplet,
  jourRelatif,
  majuscule,
  nomMois,
  versISO,
} from '../lib/dates'
import { useFoyer } from '../lib/foyer'
import { table } from '../lib/supabase'
import type { Evenement } from '../lib/types'
import { useLive } from '../lib/useLive'

const JOURS_COURTS = ['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.']
const fmtMoisCourt = new Intl.DateTimeFormat('fr-FR', { month: 'short' })

// La tuile d'un jour, façon page de calendrier : le jour de la semaine en petit, le numéro en gros
const TUILE = 'flex h-[4.25rem] w-[3.75rem] shrink-0 flex-col items-center justify-center gap-0.5 rounded-[1.1rem]'

/** Le prochain événement confirmé (ceux d'aujourd'hui déjà terminés sont ignorés) */
function prochainEvenement(evenements: Evenement[]): Occurrence | undefined {
  const jour = aujourdhui()
  const d = new Date()
  const maintenant = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  return occurrences(
    evenements.filter((e) => e.statut === 'confirme'),
    jour,
    ajouterJours(jour, 365),
  ).find((o) => o.le > jour || !o.evenement.heure || (o.evenement.heure_fin ?? o.evenement.heure) >= maintenant)
}

function resumeProchain(o: Occurrence | undefined): string {
  if (!o) return 'Rien de prévu'
  const heure = heureCourte(o.evenement.heure)
  return `Prochain : ${titreOccurrence(o)}, ${jourRelatif(o.le)}${heure ? ` à ${heure}` : ''}`
}

export function Agenda() {
  const { moi } = useFoyer()
  const [vue, setVue] = useState<'semaine' | 'mois'>('semaine')
  const [edition, setEdition] = useState<Partial<Evenement> | null>(null)
  const { lignes, setLignes, erreur, recharger } = useLive<Evenement>('evenements', () =>
    table('evenements').select('*').order('le').order('heure', { nullsFirst: true }),
  )

  const appliquer = (id: string, maj: Partial<Evenement> | null) =>
    setLignes((l) => (maj ? l?.map((e) => (e.id === id ? { ...e, ...maj } : e)) : l?.filter((e) => e.id !== id)) ?? l)

  // Les événements refusés n'apparaissent pas dans l'agenda (seulement dans « questions »)
  const visibles = useMemo(() => (lignes ?? []).filter((e) => e.statut !== 'refuse'), [lignes])
  const prochain = useMemo(() => prochainEvenement(visibles), [visibles])
  // Mêmes questions que celles affichées par QuestionsEnAttente : pour le compteur du titre
  const nbQuestions = (lignes ?? []).filter(
    (e) => (e.statut === 'question' && e.question_a === moi.cle) || (e.statut === 'refuse' && e.cree_par === moi.cle),
  ).length

  return (
    <>
      <TitrePage sousTitre={lignes ? resumeProchain(prochain) : undefined}>Agenda</TitrePage>

      <Onglets
        etiquette="Affichage"
        valeur={vue}
        changer={setVue}
        options={[
          { valeur: 'semaine', libelle: 'Semaine' },
          { valeur: 'mois', libelle: 'Mois' },
        ]}
      />

      {erreur && <Erreur message={erreur} />}
      {!lignes && !erreur && <Chargement />}

      {lignes && nbQuestions > 0 && (
        <Section titre="Questions" compte={nbQuestions}>
          <div className="px-3">
            <QuestionsEnAttente evenements={lignes} appliquer={appliquer} recharger={() => void recharger()} />
          </div>
        </Section>
      )}

      {lignes && vue === 'semaine' && <VueSemaine evenements={visibles} ouvrir={setEdition} ajouter={(le) => setEdition({ le })} />}
      {lignes && vue === 'mois' && <VueMois evenements={visibles} ouvrir={setEdition} ajouter={(le) => setEdition({ le })} />}

      {lignes && (
        <Section titre="Légende des couleurs" repli={{ id: 'agenda-legende', ouvert: false }}>
          <ul className="carte mx-3 grid grid-cols-2 gap-x-3 gap-y-3.5 p-4" aria-label="Légende des couleurs">
            {TYPES.map((t) => (
              <li key={t.cle} className="flex items-center gap-2.5 text-[0.92rem] leading-tight font-bold">
                <PuceType type={t.cle} taille={32} />
                {t.nom}
              </li>
            ))}
          </ul>
        </Section>
      )}

      <BoutonAjouter libelle="Ajouter à l'agenda" onClick={() => setEdition({})} />

      <Sheet
        ouvert={edition !== null}
        fermer={() => setEdition(null)}
        titre={edition?.id ? 'Modifier' : 'Nouvel événement'}
      >
        {edition && (
          <FormulaireEvenement
            key={edition.id ?? `nouveau-${edition.le ?? ''}`}
            evenement={edition}
            fini={() => setEdition(null)}
            appliquer={appliquer}
            recharger={() => void recharger()}
          />
        )}
      </Sheet>
    </>
  )
}

/** Le contenu d'une tuile de jour : « sam. », « 14 », et le mois quand on sort de la semaine */
function ContenuTuile({ le, estAujourdhui = false, avecMois = false }: { le: string; estAujourdhui?: boolean; avecMois?: boolean }) {
  const d = depuisISO(le)
  return (
    <>
      <span className={`text-[0.85rem] leading-none font-extrabold ${estAujourdhui ? '' : 'text-encre-2'}`}>
        {estAujourdhui ? 'auj.' : JOURS_COURTS[(d.getDay() + 6) % 7]}
      </span>
      <span className="chiffre text-[1.7rem]">{d.getDate()}</span>
      {avecMois && <span className="text-[0.85rem] leading-none font-extrabold text-encre-2">{fmtMoisCourt.format(d)}</span>}
    </>
  )
}

function VueSemaine({
  evenements,
  ouvrir,
  ajouter,
}: {
  evenements: Evenement[]
  ouvrir: (e: Evenement) => void
  ajouter: (le: string) => void
}) {
  const jour = aujourdhui()
  const fin = ajouterJours(jour, 6)
  const semaine = occurrences(evenements, jour, fin)
  const ensuite = occurrences(evenements, ajouterJours(fin, 1), ajouterJours(jour, 120)).slice(0, 8)
  const jours = Array.from({ length: 7 }, (_, i) => ajouterJours(jour, i))
  const ensuiteParJour = new Map<string, Occurrence[]>()
  for (const o of ensuite) ensuiteParJour.set(o.le, [...(ensuiteParJour.get(o.le) ?? []), o])

  return (
    <>
      <Section titre="Les 7 prochains jours" compte={semaine.length}>
        <ol className="grid gap-3 px-3">
          {jours.map((j, i) => {
            const duJour = semaine.filter((o) => o.le === j)
            const estAujourdhui = i === 0
            return (
              <li key={j} className="flex items-start gap-3">
                <button
                  type="button"
                  onClick={() => ajouter(j)}
                  className={`${TUILE} transition-transform active:translate-y-0.5 ${
                    estAujourdhui
                      ? 'bg-zone text-sur-zone shadow-[0_3px_0_var(--zone-levre)] active:shadow-[0_1px_0_var(--zone-levre)]'
                      : 'bg-surface shadow-[0_3px_0_var(--levre)] active:shadow-[0_1px_0_var(--levre)]'
                  }`}
                  aria-label={`Ajouter un événement ${jourComplet(j)}`}
                >
                  <ContenuTuile le={j} estAujourdhui={estAujourdhui} />
                </button>
                <div className="grid min-w-0 flex-1 gap-2.5">
                  {duJour.length === 0 ? (
                    <p className="flex min-h-[4.25rem] items-center px-1 text-[0.92rem] font-semibold text-encre-2">
                      {estAujourdhui ? "Rien de prévu aujourd'hui" : 'Rien de prévu'}
                    </p>
                  ) : (
                    duJour.map((o) => <CarteEvenement key={`${o.evenement.id}-${o.le}`} occurrence={o} ouvrir={ouvrir} />)
                  )}
                </div>
              </li>
            )
          })}
        </ol>
      </Section>

      {ensuite.length > 0 && (
        <Section titre="Plus tard" compte={ensuite.length} repli={{ id: 'agenda-plus-tard', ouvert: false }}>
          <ol className="grid gap-3 px-3">
            {[...ensuiteParJour].map(([le, duJour]) => (
              <li key={le} className="flex items-start gap-3">
                <span className={`${TUILE} bg-surface-2`} aria-hidden="true">
                  <ContenuTuile le={le} avecMois />
                </span>
                <span className="sr-only">{majuscule(jourComplet(le))}</span>
                <div className="grid min-w-0 flex-1 gap-2.5">
                  {duJour.map((o) => (
                    <CarteEvenement key={`${o.evenement.id}-${o.le}`} occurrence={o} ouvrir={ouvrir} />
                  ))}
                </div>
              </li>
            ))}
          </ol>
        </Section>
      )}
    </>
  )
}

// Bouton rond en relief (flèches du mois)
const ROND =
  'grid size-11 shrink-0 place-items-center rounded-full bg-surface-2 text-encre shadow-[0_3px_0_var(--levre)] transition-transform active:translate-y-0.5 active:shadow-[0_1px_0_var(--levre)]'

function VueMois({
  evenements,
  ouvrir,
  ajouter,
}: {
  evenements: Evenement[]
  ouvrir: (e: Evenement) => void
  ajouter: (le: string) => void
}) {
  const jour = aujourdhui()
  const [periode, setPeriode] = useState(() => {
    const d = depuisISO(aujourdhui())
    return { annee: d.getFullYear(), mois: d.getMonth() }
  })
  const [choisi, setChoisi] = useState(jour)
  const debut = debutMois(periode.annee, periode.mois)
  const fin = finMois(periode.annee, periode.mois)
  const duMois = occurrences(evenements, debut, fin)
  const parJour = new Map<string, Occurrence[]>()
  for (const o of duMois) parJour.set(o.le, [...(parJour.get(o.le) ?? []), o])

  const decalage = (depuisISO(debut).getDay() + 6) % 7
  const nbJours = depuisISO(fin).getDate()
  const cases: (string | null)[] = [
    ...Array<null>(decalage).fill(null),
    ...Array.from({ length: nbJours }, (_, i) => versISO(new Date(periode.annee, periode.mois, i + 1))),
  ]
  while (cases.length % 7) cases.push(null)

  function changer(delta: number) {
    setPeriode(({ annee, mois }) => {
      const d = new Date(annee, mois + delta, 1)
      return { annee: d.getFullYear(), mois: d.getMonth() }
    })
  }

  const selection = occurrences(evenements, choisi, choisi)

  return (
    <>
      <div className="carte mx-3 mt-7 p-3 pb-4">
        <div className="flex items-center gap-2 pb-3">
          <button type="button" className={ROND} onClick={() => changer(-1)} aria-label="Mois précédent">
            <ChevronLeft size={22} strokeWidth={2.75} />
          </button>
          <h2 className="flex-1 text-center text-[1.35rem] font-extrabold">{majuscule(nomMois(periode.annee, periode.mois))}</h2>
          <button type="button" className={ROND} onClick={() => changer(1)} aria-label="Mois suivant">
            <ChevronRight size={22} strokeWidth={2.75} />
          </button>
        </div>
        <div className="grid grid-cols-7 pb-1 text-center text-[0.8rem] font-extrabold text-encre-2" aria-hidden="true">
          {JOURS_COURTS.map((j) => (
            <span key={j} className="py-1">
              {j}
            </span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-x-1 gap-y-1.5" role="grid" aria-label={nomMois(periode.annee, periode.mois)}>
          {cases.map((j, i) => {
            if (!j) return <span key={`vide-${i}`} />
            const estChoisi = choisi === j
            const estAujourdhui = j === jour
            return (
              <button
                key={j}
                type="button"
                onClick={() => setChoisi(j)}
                aria-pressed={estChoisi}
                aria-label={`${jourComplet(j)}${parJour.get(j) ? `, ${parJour.get(j)?.length} événement(s)` : ''}`}
                className={`flex h-[3.15rem] flex-col items-center justify-start rounded-[0.95rem] pt-1.5 transition-transform active:translate-y-0.5 ${
                  estChoisi
                    ? 'bg-zone text-sur-zone shadow-[0_3px_0_var(--zone-levre)]'
                    : estAujourdhui
                      ? 'bg-zone-doux shadow-[inset_0_0_0_2px_var(--zone)]'
                      : ''
                }`}
              >
                <span className="chiffre text-[1.1rem]">{depuisISO(j).getDate()}</span>
                <span className="mt-1 flex gap-[3px]">
                  {(parJour.get(j) ?? []).slice(0, 3).map((o) => (
                    <span
                      key={o.evenement.id}
                      className="size-[0.4rem] rounded-full"
                      style={{ background: estChoisi ? 'var(--sur-zone)' : typeInfo(o.evenement.type).couleur }}
                    />
                  ))}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      <Section
        titre={majuscule(jourComplet(choisi))}
        compte={selection.length}
        apres={
          <button type="button" className="bouton-pilule shrink-0" onClick={() => ajouter(choisi)}>
            <Plus size={17} strokeWidth={3} aria-hidden="true" /> Ajouter
          </button>
        }
      >
        <div className="grid gap-2.5 px-3">
          {selection.length === 0 ? (
            <p className="rounded-[1.2rem] border-2 border-dashed border-levre px-4 py-5 text-center font-semibold text-encre-2">
              Rien de prévu ce jour-là.
            </p>
          ) : (
            selection.map((o) => <CarteEvenement key={`${o.evenement.id}-${o.le}`} occurrence={o} ouvrir={ouvrir} />)
          )}
        </div>
      </Section>
    </>
  )
}
