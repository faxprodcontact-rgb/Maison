import { CalendarClock, Check, ChevronDown, Flag, HelpCircle, SlidersHorizontal, X } from 'lucide-react'
import { type FormEvent, useId, useState } from 'react'
import { IMPORTANCES, type Occurrence, TYPES, heureCourte, titreOccurrence, typeInfo } from '../lib/agenda'
import { ajouterJours, aujourdhui, depuisISO, jourComplet, jourRelatif, majuscule } from '../lib/dates'
import { useFoyer } from '../lib/foyer'
import { table } from '../lib/supabase'
import type { Evenement, ImportanceEvenement, TypeEvenement } from '../lib/types'
import { Sheet } from './Sheet'
import { useToast } from './Toast'
import { Champ, Choix, Groupe, Pastille } from './ui'

type Appliquer = (id: string, maj: Partial<Evenement> | null) => void

/** La tuile carrée d'un type d'événement : sa couleur et son icône, partout pareilles */
export function PuceType({ type, taille = 40 }: { type: TypeEvenement; taille?: number }) {
  const t = typeInfo(type)
  return (
    <span
      className="grid shrink-0 place-items-center text-white"
      style={{ width: taille, height: taille, borderRadius: taille * 0.3, background: t.couleur }}
      aria-hidden="true"
    >
      <t.icone size={Math.round(taille * 0.52)} strokeWidth={2.4} />
    </span>
  )
}

/** Un événement dans une liste */
export function CarteEvenement({
  occurrence,
  ouvrir,
  avecDate = false,
}: {
  occurrence: Occurrence
  ouvrir?: (e: Evenement) => void
  avecDate?: boolean
}) {
  const e = occurrence.evenement
  const heure = heureCourte(e.heure)
  const fin = heureCourte(e.heure_fin)
  const quand = majuscule(
    [
      avecDate ? jourRelatif(occurrence.le) : null,
      heure ? `${heure}${fin ? ` – ${fin}` : ''}` : e.type === 'anniversaire' ? 'chaque année' : 'toute la journée',
    ]
      .filter(Boolean)
      .join(', '),
  )
  const Conteneur = ouvrir ? 'button' : 'div'
  return (
    <Conteneur
      {...(ouvrir ? { type: 'button' as const, onClick: () => ouvrir(e) } : {})}
      className="carte flex w-full items-center gap-3 rounded-[1.2rem] py-3 pr-3.5 pl-3 text-left transition-transform active:translate-y-0.5 active:shadow-[0_2px_0_var(--levre)]"
    >
      <PuceType type={e.type} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          {e.importance === 'important' && <Flag size={15} className="shrink-0 text-retard" fill="currentColor" aria-label="Important" />}
          <span className={`truncate text-[1.05rem] leading-snug ${e.importance === 'info' ? 'font-bold text-encre-2' : 'font-extrabold'}`}>
            {titreOccurrence(occurrence)}
          </span>
        </span>
        <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-[0.9rem] font-extrabold text-encre-2">{quand}</span>
          {e.statut === 'question' && (
            <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-[0.85rem] font-bold text-encre-2">
              <HelpCircle size={14} strokeWidth={2.5} aria-hidden="true" />
              En attente de réponse
            </span>
          )}
        </span>
      </span>
      <Pastille cle={e.pour} taille={22} />
    </Conteneur>
  )
}

/** Répondre aux questions, et relancer celles qui ont été refusées */
export function useQuestions(appliquer: Appliquer, recharger: () => void) {
  const toast = useToast()

  async function maj(e: Evenement, donnees: Partial<Evenement>, message: string) {
    appliquer(e.id, donnees)
    const { error } = await table('evenements').update(donnees).eq('id', e.id)
    if (error) toast(`Non enregistré : ${error.message}`)
    else toast(message)
    recharger()
  }

  return {
    accepter: (e: Evenement) =>
      maj(e, { statut: 'confirme', repondu_le: new Date().toISOString() }, `C'est noté dans l'agenda : ${e.titre}.`),
    refuser: (e: Evenement) =>
      maj(e, { statut: 'refuse', repondu_le: new Date().toISOString() }, 'Réponse envoyée : pas ce jour-là.'),
    reproposer: (e: Evenement, le: string) =>
      maj(e, { statut: 'question', le, repondu_le: null }, `Nouvelle date proposée : ${jourComplet(le)}.`),
    abandonner: async (e: Evenement) => {
      appliquer(e.id, null)
      const { error } = await table('evenements').delete().eq('id', e.id)
      if (error) toast(`Suppression impossible : ${error.message}`)
      else toast('Événement supprimé.')
      recharger()
    },
  }
}

// Une question attend une action : elle porte la couleur de l'onglet en bordure et en relief
const CARTE_ACTION = 'carte p-4 shadow-[inset_0_0_0_3px_var(--zone),0_4px_0_var(--zone-levre)]'

/** Les questions qui attendent quelque chose de moi */
export function QuestionsEnAttente({
  evenements,
  appliquer,
  recharger,
}: {
  evenements: Evenement[]
  appliquer: Appliquer
  recharger: () => void
}) {
  const { moi, autre, membre } = useFoyer()
  const actions = useQuestions(appliquer, recharger)
  const [autreJour, setAutreJour] = useState<Evenement | null>(null)

  const pourMoi = evenements.filter((e) => e.statut === 'question' && e.question_a === moi.cle)
  const refusees = evenements.filter((e) => e.statut === 'refuse' && e.cree_par === moi.cle)
  if (pourMoi.length === 0 && refusees.length === 0) return null

  return (
    <div className="grid gap-3.5">
      {pourMoi.map((e) => (
        <article key={e.id} className={CARTE_ACTION}>
          <p className="flex items-center gap-2 text-[0.92rem] font-extrabold text-encre-2">
            <Pastille cle={e.cree_par} taille={22} decoratif />
            {membre(e.cree_par)?.prenom} vous demande
          </p>
          <div className="mt-3 flex items-center gap-3">
            <PuceType type={e.type} taille={46} />
            <div className="min-w-0 flex-1">
              <p className="font-titre text-[1.3rem] leading-tight font-extrabold">{e.titre}</p>
              <p className="mt-0.5 font-extrabold text-encre-2">
                {majuscule(jourComplet(e.le))}
                {e.heure && `, ${heureCourte(e.heure)}`}
              </p>
            </div>
          </div>
          <div className="mt-4 flex gap-2.5">
            <button type="button" className="bouton bouton-principal flex-1" onClick={() => void actions.accepter(e)}>
              <Check size={20} strokeWidth={3} aria-hidden="true" /> Oui
            </button>
            <button type="button" className="bouton bouton-secondaire flex-1" onClick={() => void actions.refuser(e)}>
              <X size={20} strokeWidth={3} aria-hidden="true" /> Non
            </button>
          </div>
        </article>
      ))}

      {refusees.map((e) => (
        <article key={e.id} className={CARTE_ACTION}>
          <p className="flex items-center gap-2 text-[0.92rem] font-extrabold text-retard">
            <CalendarClock size={18} strokeWidth={2.5} aria-hidden="true" /> {autre.prenom} ne peut pas {jourRelatif(e.le)}
          </p>
          <div className="mt-3 flex items-center gap-3">
            <PuceType type={e.type} taille={46} />
            <div className="min-w-0 flex-1">
              <p className="font-titre text-[1.3rem] leading-tight font-extrabold">{e.titre}</p>
              <p className="mt-0.5 text-[0.95rem] font-semibold text-encre-2">Voulez-vous proposer un autre jour ?</p>
            </div>
          </div>
          <div className="mt-4 flex gap-2.5">
            <button type="button" className="bouton bouton-principal flex-1" onClick={() => setAutreJour(e)}>
              Choisir un autre jour
            </button>
            <button type="button" className="bouton bouton-secondaire" onClick={() => void actions.abandonner(e)}>
              Supprimer
            </button>
          </div>
        </article>
      ))}

      <Sheet ouvert={autreJour !== null} fermer={() => setAutreJour(null)} titre="Proposer un autre jour">
        {autreJour && (
          <AutreJour
            evenement={autreJour}
            valider={(le) => {
              void actions.reproposer(autreJour, le)
              setAutreJour(null)
            }}
          />
        )}
      </Sheet>
    </div>
  )
}

function AutreJour({ evenement, valider }: { evenement: Evenement; valider: (le: string) => void }) {
  const { autre } = useFoyer()
  const [le, setLe] = useState(ajouterJours(evenement.le > aujourdhui() ? evenement.le : aujourdhui(), 1))
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (le) valider(le)
      }}
    >
      <div className="mb-5 flex items-center gap-3 rounded-[1.2rem] bg-surface-2 p-3">
        <PuceType type={evenement.type} />
        <p className="min-w-0 flex-1 text-[0.95rem] font-semibold text-encre-2">
          <span className="block font-extrabold text-encre">{evenement.titre}</span>
          {autre.prenom} recevra de nouveau la question avec cette date.
        </p>
      </div>
      <Champ etiquette="Nouvelle date">
        <input type="date" className="champ" value={le} min={aujourdhui()} onChange={(e) => setLe(e.target.value)} required />
      </Champ>
      <button type="submit" className="bouton bouton-principal w-full">
        Proposer le {le ? jourComplet(le) : '…'}
      </button>
    </form>
  )
}

function prochainJour(jourSemaine: number): string {
  const d = depuisISO(aujourdhui()).getDay()
  const ecart = (jourSemaine - d + 7) % 7 || 7
  return ajouterJours(aujourdhui(), ecart)
}

export function FormulaireEvenement({
  evenement,
  fini,
  appliquer,
  recharger,
}: {
  evenement: Partial<Evenement>
  fini: () => void
  appliquer: Appliquer
  recharger: () => void
}) {
  const { moi, autre, membres } = useFoyer()
  const toast = useToast()
  const existant = Boolean(evenement.id)
  const [titre, setTitre] = useState(evenement.titre ?? '')
  const [type, setType] = useState<TypeEvenement>(evenement.type ?? 'rdv')
  const [le, setLe] = useState(evenement.le ?? aujourdhui())
  const [journee, setJournee] = useState(evenement.id ? !evenement.heure : true)
  const [heure, setHeure] = useState(evenement.heure?.slice(0, 5) ?? '19:00')
  const [heureFin, setHeureFin] = useState(evenement.heure_fin?.slice(0, 5) ?? '')
  const [pour, setPour] = useState(evenement.pour ?? '')
  const [importance, setImportance] = useState<ImportanceEvenement>(evenement.importance ?? 'normal')
  const [question, setQuestion] = useState(evenement.statut === 'question')
  const [anneeNaissance, setAnneeNaissance] = useState(evenement.annee_naissance ? String(evenement.annee_naissance) : '')
  const [notes, setNotes] = useState(evenement.notes ?? '')
  // Importance et notes sont repliées, sauf si l'événement en a déjà
  const [plusOuvert, setPlusOuvert] = useState(() => Boolean(evenement.notes) || (evenement.importance ?? 'normal') !== 'normal')
  const idPlus = useId()
  const anniversaire = type === 'anniversaire'
  const peutQuestionner = !anniversaire && (!existant || evenement.cree_par === moi.cle)

  async function enregistrer(e: FormEvent) {
    e.preventDefault()
    if (!titre.trim() || !le) return
    const annee = Number.parseInt(anneeNaissance, 10)
    const donnees: Partial<Evenement> = {
      titre: majuscule(titre.trim()),
      type,
      le,
      heure: journee || anniversaire ? null : heure || null,
      heure_fin: journee || anniversaire ? null : heureFin || null,
      pour: pour || null,
      importance,
      notes: notes.trim() || null,
      annuel: anniversaire,
      annee_naissance: anniversaire && annee > 1900 ? annee : null,
    }
    if (peutQuestionner) {
      const devientQuestion = question && evenement.statut !== 'question'
      donnees.statut = question ? 'question' : 'confirme'
      donnees.question_a = question ? autre.cle : null
      if (devientQuestion) donnees.repondu_le = null
    }
    fini()
    if (existant && evenement.id) {
      appliquer(evenement.id, donnees)
      const { error } = await table('evenements').update(donnees).eq('id', evenement.id)
      if (error) toast(`Non enregistré : ${error.message}`)
    } else {
      const { error } = await table('evenements').insert({ ...donnees, cree_par: moi.cle })
      if (error) toast(`Non enregistré : ${error.message}`)
      else toast(question ? `Question envoyée à ${autre.prenom}.` : 'Ajouté à l’agenda.')
    }
    recharger()
  }

  async function supprimer() {
    if (!evenement.id) return
    fini()
    appliquer(evenement.id, null)
    const { error } = await table('evenements').delete().eq('id', evenement.id)
    if (error) toast(`Suppression impossible : ${error.message}`)
    else toast('Supprimé de l’agenda.')
    recharger()
  }

  const raccourcis = [
    { libelle: "Aujourd'hui", date: aujourdhui() },
    { libelle: 'Demain', date: ajouterJours(aujourdhui(), 1) },
    { libelle: 'Samedi', date: prochainJour(6) },
    { libelle: 'Dimanche', date: prochainJour(0) },
  ]

  // Ce qui est choisi dans les options, lisible même quand elles sont repliées
  const resumeOptions = [importance !== 'normal' && IMPORTANCES.find((i) => i.cle === importance)?.nom, notes.trim() && 'notes']
    .filter(Boolean)
    .join(', ')

  return (
    <form onSubmit={enregistrer}>
      <Champ etiquette={anniversaire ? 'Anniversaire de' : 'Quoi ?'}>
        <input
          className="champ"
          value={titre}
          onChange={(e) => setTitre(e.target.value)}
          placeholder={anniversaire ? 'Ex. Guillaume' : 'Ex. Dîner chez Guillaume'}
          required
          autoFocus={!existant}
        />
      </Champ>

      <Groupe etiquette="Type">
        <div className="grid grid-cols-3 gap-2">
          {TYPES.map((t) => {
            const choisi = type === t.cle
            return (
              <button
                key={t.cle}
                type="button"
                aria-pressed={choisi}
                onClick={() => setType(t.cle)}
                className={`flex flex-col items-center gap-1.5 rounded-[1.1rem] px-1 pt-2.5 pb-2 text-center text-[0.85rem] leading-tight font-extrabold transition-transform active:translate-y-0.5 ${
                  choisi ? 'bg-encre text-fond shadow-[0_3px_0_var(--encre-levre)]' : 'bg-surface-2 text-encre-2 shadow-[0_3px_0_var(--levre)]'
                }`}
              >
                <PuceType type={t.cle} taille={36} />
                {t.nom}
              </button>
            )
          })}
        </div>
      </Groupe>

      <Groupe etiquette={anniversaire ? 'Date (revient chaque année)' : 'Quand ?'}>
        {!anniversaire && (
          <div className="mb-2.5 flex flex-wrap gap-2">
            {raccourcis.map((r) => (
              <button key={r.libelle} type="button" className="puce" aria-pressed={le === r.date} onClick={() => setLe(r.date)}>
                {r.libelle}
              </button>
            ))}
          </div>
        )}
        <input type="date" className="champ" value={le} onChange={(e) => setLe(e.target.value)} aria-label="Date" required />
        {!anniversaire && (
          <>
            <label className="mt-3 flex items-center gap-3 py-1 font-bold">
              <span className="flex-1">Toute la journée</span>
              <input type="checkbox" role="switch" className="interrupteur" checked={journee} onChange={(e) => setJournee(e.target.checked)} />
            </label>
            {!journee && (
              <div className="deplier mt-3 flex items-center gap-3">
                <input type="time" className="champ" value={heure} onChange={(e) => setHeure(e.target.value)} aria-label="Heure de début" />
                <span className="font-bold text-encre-2">à</span>
                <input type="time" className="champ" value={heureFin} onChange={(e) => setHeureFin(e.target.value)} aria-label="Heure de fin (facultatif)" />
              </div>
            )}
          </>
        )}
      </Groupe>

      {anniversaire && (
        <Champ etiquette="Année de naissance (facultatif, pour afficher l'âge)">
          <input
            className="champ nombre"
            inputMode="numeric"
            placeholder="Ex. 1992"
            value={anneeNaissance}
            onChange={(e) => setAnneeNaissance(e.target.value.replace(/\D/g, '').slice(0, 4))}
          />
        </Champ>
      )}

      {!anniversaire && (
        <Groupe etiquette="Pour qui ?">
          <Choix
            etiquette="Pour qui ?"
            valeur={pour}
            changer={setPour}
            options={[
              { valeur: '', libelle: <><Pastille cle={null} taille={18} decoratif /> Nous deux</> },
              ...membres.map((m) => ({ valeur: m.cle, libelle: <><Pastille cle={m.cle} taille={18} decoratif /> {m.prenom}</> })),
            ]}
          />
        </Groupe>
      )}

      {peutQuestionner && (
        <label className="mb-5 flex items-start gap-3 rounded-[1.2rem] bg-zone-doux px-4 py-3.5">
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2 font-extrabold">
              <HelpCircle size={18} strokeWidth={2.5} className="shrink-0" aria-hidden="true" />
              Demander d'abord à {autre.prenom}
            </span>
            <span className="mt-0.5 block text-[0.88rem] font-semibold text-encre-2">
              {autre.prenom} répond oui ou non. Si c'est oui, c'est ajouté à l'agenda ; sinon vous pourrez proposer un autre jour.
            </span>
          </span>
          <input type="checkbox" role="switch" className="interrupteur mt-0.5" checked={question} onChange={(e) => setQuestion(e.target.checked)} />
        </label>
      )}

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
            {resumeOptions ? majuscule(resumeOptions) : 'Importance, notes'}
          </span>
        </span>
        <ChevronDown size={20} strokeWidth={2.75} className={`shrink-0 text-encre-2 transition-transform ${plusOuvert ? 'rotate-180' : ''}`} />
      </button>

      <div id={idPlus} hidden={!plusOuvert} className="deplier">
        <Groupe etiquette="Importance">
          <Choix etiquette="Importance" valeur={importance} changer={setImportance} options={IMPORTANCES.map((i) => ({ valeur: i.cle, libelle: i.nom }))} />
          <p className="mt-2 text-[0.88rem] font-semibold text-encre-2">{IMPORTANCES.find((i) => i.cle === importance)?.aide}</p>
        </Groupe>

        <Champ etiquette="Notes">
          <textarea className="champ min-h-16" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Adresse, à apporter, etc." />
        </Champ>
      </div>

      <div className="mt-2 flex gap-3">
        {existant && (
          <button type="button" className="bouton bouton-secondaire bouton-danger" onClick={() => void supprimer()}>
            Supprimer
          </button>
        )}
        <button type="submit" className="bouton bouton-principal flex-1">
          {existant ? 'Enregistrer' : question ? `Envoyer la question à ${autre.prenom}` : 'Ajouter à l’agenda'}
        </button>
      </div>
    </form>
  )
}
