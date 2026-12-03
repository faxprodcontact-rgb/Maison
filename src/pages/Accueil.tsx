import { BellRing, ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { CarteEvenement, QuestionsEnAttente } from '../components/Agenda'
import { MaisonDessin, couleurTexteSurCiel, momentDeLaJournee } from '../components/MaisonDessin'
import { Messages } from '../components/Messages'
import { BandeauNotifications } from '../components/Notifications'
import { Pastille } from '../components/ui'
import { aRappeler } from '../lib/agenda'
import { categorieEntretien } from '../lib/categories'
import { aujourdhui, delai, jourComplet, majuscule } from '../lib/dates'
import { aPrevoirMaintenant } from '../lib/entretien'
import { useFoyer } from '../lib/foyer'
import { table } from '../lib/supabase'
import type { Entretien, Evenement } from '../lib/types'
import { useLive } from '../lib/useLive'

export function Accueil() {
  const { moi } = useFoyer()
  const moment = momentDeLaJournee()
  const texte = couleurTexteSurCiel(moment)
  const salut = moment === 'soir' || moment === 'nuit' ? 'Bonsoir' : 'Bonjour'

  const { lignes: evenements, setLignes, recharger } = useLive<Evenement>('evenements', () =>
    table('evenements').select('*').order('le'),
  )
  const { lignes: entretien } = useLive<Entretien>('entretien', () =>
    table('entretien').select('*').not('prochaine', 'is', null).order('prochaine'),
  )

  const appliquer = (id: string, maj: Partial<Evenement> | null) =>
    setLignes((l) => (maj ? l?.map((e) => (e.id === id ? { ...e, ...maj } : e)) : l?.filter((e) => e.id !== id)) ?? l)

  const rappels = aRappeler(evenements ?? [])
  const aEntretenir = (entretien ?? []).filter(aPrevoirMaintenant).slice(0, 4)
  const questions = (evenements ?? []).filter(
    (e) => (e.statut === 'question' && e.question_a === moi.cle) || (e.statut === 'refuse' && e.cree_par === moi.cle),
  )
  const rienABientot = rappels.length === 0 && aEntretenir.length === 0 && questions.length === 0

  return (
    <>
      <header className="relative overflow-hidden rounded-b-[2.2rem] shadow-[0_5px_0_var(--zone-levre)]">
        <MaisonDessin moment={moment} className="block aspect-[4/3] max-h-[24rem] w-full" />
        <div
          className="absolute inset-x-0 top-0 flex items-start gap-3 px-5 pt-[calc(env(safe-area-inset-top)+1.25rem)]"
          style={{ color: texte }}
        >
          <div className="flex-1">
            <p className="text-[1rem] font-bold opacity-85">{majuscule(jourComplet(aujourdhui()))}</p>
            <h1 className="titre-page mt-1">
              {salut} {moi.prenom}
            </h1>
          </div>
          <Link to="/reglages" aria-label="Réglages" className="rounded-full">
            <Pastille cle={moi.cle} taille={40} />
          </Link>
        </div>
      </header>

      <BandeauNotifications />

      {!rienABientot && (
        <section aria-labelledby="titre-bientot" className="mt-7 px-3">
          <h2 id="titre-bientot" className="flex items-center gap-2 px-2 pb-3 text-[1.45rem] font-extrabold">
            Bientôt
            <span className="bulle">{rappels.length + aEntretenir.length + questions.length}</span>
          </h2>
          <div className="grid gap-3.5">
            {evenements && (
              <div data-zone="framboise" className="grid gap-3.5 empty:hidden">
                <QuestionsEnAttente evenements={evenements} appliquer={appliquer} recharger={() => void recharger()} />
              </div>
            )}
            {rappels.map((o) => (
              <Link key={`${o.evenement.id}-${o.le}`} to="/agenda" data-zone="framboise" className="block rounded-[1.2rem]">
                <CarteEvenement occurrence={o} avecDate />
              </Link>
            ))}
            {aEntretenir.map((e) => {
              const c = categorieEntretien(e.categorie)
              return (
                <Link
                  key={e.id}
                  to="/entretien"
                  data-zone="abricot"
                  className="carte flex items-start gap-3 px-3.5 py-3 active:translate-y-0.5"
                >
                  <span className="grid size-11 shrink-0 place-items-center rounded-[0.9rem] bg-zone-doux">
                    <c.icone size={20} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5 font-extrabold">
                      <BellRing size={15} className="shrink-0 text-retard" /> {e.titre}
                    </span>
                    <span className="mt-0.5 block text-[0.9rem] text-encre-2">
                      {e.prochaine && e.prochaine < aujourdhui() ? 'En retard. ' : `${majuscule(delai(e.prochaine ?? ''))}. `}
                      {e.rappel}
                    </span>
                  </span>
                  <ChevronRight size={20} className="mt-2.5 shrink-0 text-encre-3" />
                </Link>
              )
            })}
          </div>
        </section>
      )}

      <div className="mt-8">
        <Messages />
      </div>
    </>
  )
}
