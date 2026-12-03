import { AlarmClock, CalendarPlus, ChevronDown, ChevronRight, Plus } from 'lucide-react'
import { type FormEvent, useId, useMemo, useState } from 'react'
import { PenseBete } from '../components/PenseBete'
import { PlanMaison } from '../components/PlanMaison'
import { Sheet } from '../components/Sheet'
import { FormulaireTache, LigneTache, useTerminerTache } from '../components/Taches'
import { useToast } from '../components/Toast'
import { BoutonAjouter, Chargement, Choix, Erreur, Liste, Onglets, Pastille, Section, TitrePage, Vide, useTiroir } from '../components/ui'
import { ajouterJours, aujourdhui, majuscule } from '../lib/dates'
import { useFoyer } from '../lib/foyer'
import { AUTRES_PIECES, GENRES, type Piece, TOUTES_PIECES } from '../lib/pieces'
import { table } from '../lib/supabase'
import type { GenreTache, Tache } from '../lib/types'
import { useLive } from '../lib/useLive'

type Onglet = 'pense' | 'plan' | 'autres' | 'tout'

/** La tuile d'une pièce : sa couleur sur le plan, la teinte de l'onglet pour les pièces hors plan */
function fondPiece(p: Piece): string {
  return AUTRES_PIECES.includes(p) ? 'var(--zone-doux)' : p.couleur
}

export function Taches() {
  const { membres } = useFoyer()
  const [onglet, setOnglet] = useState<Onglet>('pense')
  const [filtre, setFiltre] = useState('tout')
  const [pieceOuverte, setPieceOuverte] = useState<Piece | null>(null)
  const [edition, setEdition] = useState<Partial<Tache> | null>(null)

  const ilYa14Jours = ajouterJours(aujourdhui(), -14)
  const { lignes, setLignes, erreur, recharger } = useLive<Tache>('taches', () =>
    table('taches')
      .select('*')
      .or(`fait_le.is.null,fait_le.gte.${ilYa14Jours}`)
      .order('echeance', { ascending: true, nullsFirst: false })
      .order('cree_le'),
  )

  const appliquer = (id: string, maj: Partial<Tache> | null) =>
    setLignes((l) => (maj ? l?.map((t) => (t.id === id ? { ...t, ...maj } : t)) : l?.filter((t) => t.id !== id)) ?? l)
  const terminer = useTerminerTache(appliquer, () => void recharger())

  const aFaire = useMemo(() => (lignes ?? []).filter((t) => !t.fait_le), [lignes])
  const compteurs = useMemo(() => {
    const c: Record<string, number> = {}
    for (const t of aFaire) if (t.piece) c[t.piece] = (c[t.piece] ?? 0) + 1
    return c
  }, [aFaire])
  const nbEnRetard = aFaire.filter((t) => t.echeance && t.echeance < aujourdhui()).length

  return (
    <>
      <TitrePage
        sousTitre={
          lignes &&
          (aFaire.length === 0 ? (
            'Rien à faire'
          ) : (
            <span className="nombre">
              {aFaire.length} à faire{nbEnRetard > 0 && `, dont ${nbEnRetard} en retard`}
            </span>
          ))
        }
      >
        Tâches
      </TitrePage>

      <Onglets
        etiquette="Affichage"
        valeur={onglet}
        changer={setOnglet}
        options={[
          { valeur: 'pense', libelle: 'Pense-bête' },
          { valeur: 'plan', libelle: 'Plan' },
          { valeur: 'autres', libelle: 'Autres pièces' },
          { valeur: 'tout', libelle: 'Tout' },
        ]}
      />

      {erreur && <Erreur message={erreur} />}
      {!lignes && !erreur && <Chargement />}

      {lignes && onglet === 'pense' && (
        <PenseBete
          taches={lignes}
          terminer={terminer}
          modifier={setEdition}
          ajouterLocal={(nouvelles) => setLignes((l) => [...(l ?? []), ...nouvelles])}
          recharger={() => void recharger()}
        />
      )}

      {lignes && onglet === 'plan' && (
        <div className="px-3">
          <div className="carte p-2">
            <PlanMaison compteurs={compteurs} ouvrir={setPieceOuverte} />
          </div>
          <p className="px-3 pt-4 text-[0.92rem] font-semibold text-encre-2">
            Touchez une pièce pour voir ce qu'il y a à y faire, ou y ajouter quelque chose.
          </p>
        </div>
      )}

      {lignes && onglet === 'autres' && (
        <div className="grid grid-cols-2 gap-3 px-3">
          {AUTRES_PIECES.map((p) => {
            const n = compteurs[p.cle] ?? 0
            return (
              <button
                key={p.cle}
                type="button"
                onClick={() => setPieceOuverte(p)}
                className="carte flex flex-col items-start gap-3 p-4 text-left transition-transform active:translate-y-0.5 active:shadow-[0_2px_0_var(--levre)]"
              >
                {/* Tuile en couleur quand il y a quelque chose à faire dans la pièce */}
                <span
                  className={`grid size-12 place-items-center rounded-[0.9rem] ${
                    n > 0 ? 'bg-zone text-sur-zone shadow-[0_3px_0_var(--zone-levre)]' : 'bg-zone-doux text-encre'
                  }`}
                >
                  <p.icone size={24} strokeWidth={2.25} aria-hidden="true" />
                </span>
                <span>
                  <span className="block font-titre text-[1.15rem] leading-tight font-bold">{p.nom}</span>
                  <span className={`mt-0.5 block text-[0.9rem] ${n > 0 ? 'font-extrabold text-encre' : 'font-semibold text-encre-2'}`}>
                    {n === 0 ? 'Rien à faire' : `${n} à faire`}
                  </span>
                </span>
              </button>
            )
          })}
        </div>
      )}

      {lignes && onglet === 'tout' && (
        <VueGlobale
          taches={aFaire}
          filtre={filtre}
          setFiltre={setFiltre}
          membres={membres.map((m) => ({ cle: m.cle, prenom: m.prenom }))}
          terminer={terminer}
          modifier={setEdition}
          ouvrirPiece={setPieceOuverte}
        />
      )}

      <BoutonAjouter libelle="Ajouter une tâche" onClick={() => setEdition({})} />

      <Sheet ouvert={pieceOuverte !== null && edition === null} fermer={() => setPieceOuverte(null)} titre={pieceOuverte?.nom ?? ''}>
        {pieceOuverte && (
          <FichePiece
            piece={pieceOuverte}
            taches={(lignes ?? []).filter((t) => t.piece === pieceOuverte.cle)}
            terminer={terminer}
            modifier={setEdition}
            ajouterLocal={(t) => setLignes((l) => [...(l ?? []), t])}
            recharger={() => void recharger()}
          />
        )}
      </Sheet>

      <Sheet ouvert={edition !== null} fermer={() => setEdition(null)} titre={edition?.id ? 'Modifier la tâche' : 'Nouvelle tâche'}>
        {edition && (
          <FormulaireTache
            key={edition.id ?? `nouvelle-${edition.piece ?? ''}`}
            tache={edition}
            fini={() => setEdition(null)}
            appliquer={appliquer}
            recharger={() => void recharger()}
          />
        )}
      </Sheet>
    </>
  )
}

/** Liste posée dans un panneau blanc : un liseré pour la détacher du fond */
const LISTE_PANNEAU = 'liste overflow-hidden rounded-[1.2rem] border-2 border-trait bg-surface'

/** Ce qu'il y a à faire dans une pièce, avec un ajout rapide */
function FichePiece({
  piece,
  taches,
  terminer,
  modifier,
  ajouterLocal,
  recharger,
}: {
  piece: Piece
  taches: Tache[]
  terminer: (t: Tache) => void
  modifier: (t: Partial<Tache>) => void
  ajouterLocal: (t: Tache) => void
  recharger: () => void
}) {
  const toast = useToast()
  const { moi } = useFoyer()
  const [titre, setTitre] = useState('')
  const [genre, setGenre] = useState<GenreTache>('faire')
  const [voirFaites, basculerFaites] = useTiroir('taches-piece-faites', false)
  const idFaites = useId()
  const aFaire = taches.filter((t) => !t.fait_le)
  const faites = taches.filter((t) => t.fait_le)

  async function ajouter(e: FormEvent) {
    e.preventDefault()
    const propre = titre.trim()
    if (!propre) return
    setTitre('')
    const nouvelle: Tache = {
      id: crypto.randomUUID(),
      titre: majuscule(propre),
      piece: piece.cle,
      genre,
      qui: null,
      echeance: null,
      repetition: 'aucune',
      intervalle: 1,
      fait_le: null,
      fait_par: null,
      notes: null,
      cree_le: new Date().toISOString(),
    }
    ajouterLocal(nouvelle)
    const { error } = await table('taches').insert({ id: nouvelle.id, titre: nouvelle.titre, piece: piece.cle, genre, cree_par: moi.cle })
    if (error) {
      toast(`Non enregistré : ${error.message}`)
      recharger()
    }
  }

  return (
    <div>
      <form onSubmit={ajouter} className="mb-6">
        <div className="flex gap-2">
          <input
            className="champ flex-1"
            value={titre}
            onChange={(e) => setTitre(e.target.value)}
            placeholder="Ex. changer l'ampoule, réparer la poignée"
            aria-label={`Nouvelle chose à faire : ${piece.nom}`}
            enterKeyHint="done"
          />
          <button
            type="submit"
            disabled={!titre.trim()}
            className="grid w-13 shrink-0 place-items-center rounded-[1rem] bg-zone text-sur-zone shadow-[0_3px_0_var(--zone-levre)] transition-transform active:translate-y-0.5 disabled:opacity-45 disabled:active:translate-y-0"
            aria-label="Ajouter"
          >
            <Plus size={24} strokeWidth={2.75} />
          </button>
        </div>
        <div role="radiogroup" aria-label="Genre" className="mt-3 flex flex-wrap gap-1.5">
          {GENRES.map((g) => (
            <button
              key={g.cle}
              type="button"
              role="radio"
              aria-checked={genre === g.cle}
              className="puce !px-3 !py-1.5 !text-[0.87rem]"
              onClick={() => setGenre(g.cle)}
            >
              <g.icone size={15} strokeWidth={2.4} />
              {g.nom}
            </button>
          ))}
        </div>
      </form>

      <h3 className="mb-2.5 flex items-center gap-2 px-1 text-[1.15rem]">
        À faire
        {aFaire.length > 0 && <span className="bulle">{aFaire.length}</span>}
      </h3>
      {aFaire.length === 0 ? (
        <p className="rounded-[1.2rem] border-2 border-dashed border-levre px-4 py-5 text-center font-semibold text-encre-2">
          Rien à faire ici pour le moment.
        </p>
      ) : (
        <ul className={LISTE_PANNEAU}>
          {aFaire.map((t) => (
            <LigneTache key={t.id} tache={t} terminer={terminer} modifier={modifier} />
          ))}
        </ul>
      )}

      {faites.length > 0 && (
        <div className="mt-6">
          <h3 className="text-[1.15rem]">
            <button
              type="button"
              onClick={basculerFaites}
              aria-expanded={voirFaites}
              aria-controls={idFaites}
              className="flex w-full items-center gap-2 rounded-2xl px-1 py-1 text-left active:bg-surface-2"
            >
              <span className="min-w-0">Ce qui a été fait</span>
              <span className="bulle">{faites.length}</span>
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-surface-2 text-encre-2 shadow-[0_2px_0_var(--levre)]">
                <ChevronDown size={18} strokeWidth={2.75} className={`transition-transform ${voirFaites ? 'rotate-180' : ''}`} />
              </span>
            </button>
          </h3>
          <ul id={idFaites} hidden={!voirFaites} className={`deplier mt-2.5 ${LISTE_PANNEAU}`}>
            {faites.map((t) => (
              <LigneTache key={t.id} tache={t} terminer={terminer} modifier={modifier} />
            ))}
          </ul>
        </div>
      )}

      <button type="button" className="bouton bouton-secondaire mt-7 w-full text-[0.95rem]" onClick={() => modifier({ piece: piece.cle })}>
        <CalendarPlus size={19} strokeWidth={2.4} className="shrink-0" aria-hidden="true" />
        Ajouter avec une date, une personne ou une répétition
      </button>
    </div>
  )
}

function VueGlobale({
  taches,
  filtre,
  setFiltre,
  membres,
  terminer,
  modifier,
  ouvrirPiece,
}: {
  taches: Tache[]
  filtre: string
  setFiltre: (f: string) => void
  membres: { cle: string; prenom: string }[]
  terminer: (t: Tache) => void
  modifier: (t: Tache) => void
  ouvrirPiece: (p: Piece) => void
}) {
  const visibles = taches.filter((t) => filtre === 'tout' || t.qui === filtre || t.qui === null)
  const groupes = [
    ...TOUTES_PIECES.map((p) => ({ piece: p as Piece | null, taches: visibles.filter((t) => t.piece === p.cle) })),
    { piece: null, taches: visibles.filter((t) => !t.piece || !TOUTES_PIECES.some((p) => p.cle === t.piece)) },
  ].filter((g) => g.taches.length > 0)
  const enRetard = visibles.filter((t) => t.echeance && t.echeance < aujourdhui()).length

  return (
    <>
      <div className="px-5 pb-5">
        <Choix
          etiquette="Afficher les tâches de"
          valeur={filtre}
          changer={setFiltre}
          options={[
            { valeur: 'tout', libelle: 'Toutes' },
            ...membres.map((m) => ({
              valeur: m.cle,
              libelle: (
                <>
                  <Pastille cle={m.cle} taille={18} decoratif /> {m.prenom}
                </>
              ),
            })),
          ]}
        />
      </div>

      {enRetard > 0 && (
        <p className="carte mx-3 mb-6 flex items-center gap-3 px-4 py-3 font-extrabold text-retard">
          <AlarmClock size={20} strokeWidth={2.5} className="shrink-0" aria-hidden="true" />
          {enRetard} en retard
        </p>
      )}

      {groupes.length === 0 && <Vide titre="Rien à faire dans toute la maison." />}

      <div>
        {groupes.map(({ piece: p, taches: liste }) => (
          <Section
            key={p?.cle ?? 'sans-piece'}
            compte={p ? undefined : liste.length}
            titre={
              p ? (
                // Le titre de la pièce ouvre sa fiche
                <button
                  type="button"
                  className="-my-1 flex min-w-0 flex-1 items-center gap-2.5 rounded-2xl py-1 text-left active:bg-surface-2"
                  onClick={() => ouvrirPiece(p)}
                >
                  <span className="grid size-10 shrink-0 place-items-center rounded-[0.9rem] text-encre" style={{ background: fondPiece(p) }}>
                    <p.icone size={20} strokeWidth={2.25} aria-hidden="true" />
                  </span>
                  <span className="min-w-0 truncate">{p.nom}</span>
                  <span className="bulle">{liste.length}</span>
                  <ChevronRight size={20} strokeWidth={2.75} className="ml-auto shrink-0 text-encre-2" aria-hidden="true" />
                </button>
              ) : (
                <span className="text-encre-2">Sans pièce</span>
              )
            }
          >
            <Liste>
              {liste.map((t) => (
                <LigneTache key={t.id} tache={t} terminer={terminer} modifier={modifier} />
              ))}
            </Liste>
          </Section>
        ))}
      </div>
    </>
  )
}
