import { ArrowUpRight, BellRing, ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { CarteEvenement, QuestionsEnAttente } from '../components/Agenda'
import { MaisonDessin, couleurTexteSurCiel, momentDeLaJournee } from '../components/MaisonDessin'
import { Messages } from '../components/Messages'
import { BandeauNotifications } from '../components/Notifications'
import { Pastille } from '../components/ui'
import { aRappeler, heureCourte, occurrences, titreOccurrence } from '../lib/agenda'
import { categorieEntretien, euros } from '../lib/categories'
import { ajouterJours, aujourdhui, debutMois, delai, finMois, jourComplet, jourRelatif, majuscule } from '../lib/dates'
import { aPrevoirMaintenant } from '../lib/entretien'
import { useFoyer } from '../lib/foyer'
import { table } from '../lib/supabase'
import type { Entretien, Evenement } from '../lib/types'
import { useLive } from '../lib/useLive'

type TacheCourte = { id: string; titre: string; echeance: string | null }
type ArticleCourt = { id: string; nom: string }
type DepenseCourte = { montant: number; est_remboursement: boolean }

export function Accueil() {
  const { moi } = useFoyer()
  const moment = momentDeLaJournee()
  const texteCiel = couleurTexteSurCiel(moment)
  const salut = moment === 'soir' || moment === 'nuit' ? 'Bonsoir' : 'Bonjour'
  const jour = aujourdhui()
  const maintenant = new Date()
  const debut = debutMois(maintenant.getFullYear(), maintenant.getMonth())
  const fin = finMois(maintenant.getFullYear(), maintenant.getMonth())

  const { lignes: evenements, setLignes, recharger } = useLive<Evenement>('evenements', () =>
    table('evenements').select('*').order('le'),
  )
  const { lignes: entretien } = useLive<Entretien>('entretien', () =>
    table('entretien').select('*').not('prochaine', 'is', null).order('prochaine'),
  )
  const { lignes: taches } = useLive<TacheCourte>('taches', () =>
    table('taches').select('id, titre, echeance').is('fait_le', null).lte('echeance', jour).order('echeance'),
  )
  const { lignes: courses } = useLive<ArticleCourt>('courses', () =>
    table('courses').select('id, nom').eq('coche', false).order('cree_le', { ascending: false }),
  )
  const { lignes: depenses } = useLive<DepenseCourte>(
    'depenses',
    () => table('depenses').select('montant, est_remboursement').gte('le', debut).lte('le', fin),
    [debut],
  )

  const appliquer = (id: string, maj: Partial<Evenement> | null) =>
    setLignes((l) => (maj ? l?.map((e) => (e.id === id ? { ...e, ...maj } : e)) : l?.filter((e) => e.id !== id)) ?? l)

  const rappels = aRappeler(evenements ?? [])
  const aEntretenir = (entretien ?? []).filter(aPrevoirMaintenant).slice(0, 4)
  const questions = (evenements ?? []).filter(
    (e) => (e.statut === 'question' && e.question_a === moi.cle) || (e.statut === 'refuse' && e.cree_par === moi.cle),
  )
  const rienABientot = rappels.length === 0 && aEntretenir.length === 0 && questions.length === 0

  const confirmes = (evenements ?? []).filter((e) => e.statut === 'confirme')
  const prochain = occurrences(confirmes, jour, ajouterJours(jour, 60))[0]
  const cetteSemaine = occurrences(confirmes, jour, ajouterJours(jour, 6)).length
  const prochainEntretien = (entretien ?? [])[0]
  const entretienEnRetard = !!prochainEntretien?.prochaine && prochainEntretien.prochaine < jour
  const depenseDuMois = (depenses ?? []).filter((d) => !d.est_remboursement).reduce((s, d) => s + Number(d.montant), 0)
  const nbDepenses = (depenses ?? []).filter((d) => !d.est_remboursement).length

  return (
    <>
      <header className="flex items-end gap-3 px-5 pt-[calc(env(safe-area-inset-top)+1.5rem)] pb-4">
        <div className="min-w-0 flex-1">
          <p className="mb-0.5 text-[0.88rem] font-medium text-encre-2">{majuscule(jourComplet(jour))}</p>
          <h1 className="titre-page">
            {salut} {moi.prenom}
          </h1>
        </div>
        <Link to="/reglages" aria-label="Réglages" className="rounded-full">
          <Pastille cle={moi.cle} taille={42} />
        </Link>
      </header>

      <BandeauNotifications />

      <div className="bento px-3">
        {/* La maison : la grande case du haut, avec le prochain rendez-vous posé sur le ciel */}
        <Link to="/agenda" className="relative col-span-2 block overflow-hidden rounded-[var(--rayon)] active:scale-[0.99]">
          <MaisonDessin moment={moment} className="block aspect-[16/10] w-full" />
          <span
            className="absolute inset-x-0 top-0 flex items-start justify-between gap-3 p-4"
            style={{ color: texteCiel }}
          >
            <span className="min-w-0">
              <span className="block text-[0.8rem] font-semibold opacity-85">
                {prochain ? 'Prochain dans l’agenda' : 'Agenda'}
              </span>
              <span className="mt-0.5 block font-titre text-[1.35rem] leading-tight font-semibold">
                {evenements ? (prochain ? titreOccurrence(prochain) : 'Rien de prévu') : '…'}
              </span>
              {prochain && (
                <span className="mt-0.5 block text-[0.88rem] font-semibold opacity-85">
                  {majuscule(jourRelatif(prochain.le))}
                  {heureCourte(prochain.evenement.heure) ? ` · ${heureCourte(prochain.evenement.heure)}` : ''}
                </span>
              )}
            </span>
            <ArrowUpRight size={20} className="mt-0.5 shrink-0 opacity-85" aria-hidden="true" />
          </span>
        </Link>

        <Link to="/taches" className="case-bento min-h-[9.5rem] justify-between bg-accent text-sur-zone">
          <span className="flex items-center justify-between text-[0.85rem] font-semibold">
            Tâches du jour <ArrowUpRight size={18} aria-hidden="true" />
          </span>
          <span className="chiffre text-[2.9rem] font-bold">{taches ? taches.length : '…'}</span>
          <span className="line-clamp-2 text-[0.82rem] leading-snug font-medium">
            {taches && (taches[0]?.titre ?? 'Rien pour aujourd’hui')}
          </span>
        </Link>

        <Link to="/courses" className="case-bento min-h-[9.5rem] justify-between">
          <span className="case-bento-titre flex items-center justify-between">
            Courses <ArrowUpRight size={18} aria-hidden="true" />
          </span>
          <span className="chiffre text-[2.9rem] font-bold">{courses ? courses.length : '…'}</span>
          <span className="line-clamp-2 text-[0.82rem] leading-snug text-encre-2">
            {courses && (courses.length === 0 ? 'La liste est vide' : courses.slice(0, 3).map((a) => a.nom).join(', '))}
          </span>
        </Link>

        <Link to="/budget" className="case-bento col-span-2 flex-row bg-vedette text-[var(--sur-vedette)] items-center justify-between gap-4 py-5">
          <span className="min-w-0">
            <span className="block text-[0.85rem] font-medium text-[var(--vedette-texte-2)]">
              Dépensé en {majuscule(new Intl.DateTimeFormat('fr-FR', { month: 'long' }).format(maintenant))}
            </span>
            <span className="chiffre mt-1.5 block text-[2.3rem]">{depenses ? euros(depenseDuMois, true) : '…'}</span>
          </span>
          <span className="shrink-0 rounded-full bg-accent px-3 py-1.5 text-[0.8rem] font-semibold text-sur-zone">
            {nbDepenses} dépense{nbDepenses > 1 ? 's' : ''}
          </span>
        </Link>

        <Link to="/entretien" className="case-bento">
          <span className="case-bento-titre">Entretien</span>
          {prochainEntretien ? (
            <>
              <span className="font-titre text-[1.1rem] leading-tight font-semibold">{prochainEntretien.titre}</span>
              <span className={`text-[0.82rem] font-semibold ${entretienEnRetard ? 'text-retard' : 'text-encre-2'}`}>
                {entretienEnRetard ? 'En retard' : majuscule(delai(prochainEntretien.prochaine ?? jour))}
              </span>
            </>
          ) : (
            <span className="text-[0.88rem] text-encre-2">{entretien ? 'Rien de prévu' : '…'}</span>
          )}
        </Link>

        <Link to="/agenda" className="case-bento">
          <span className="case-bento-titre">Cette semaine</span>
          <span className="chiffre text-[2.3rem] font-bold">{evenements ? cetteSemaine : '…'}</span>
          <span className="text-[0.82rem] text-encre-2">
            {cetteSemaine > 1 ? 'événements' : 'événement'} dans l’agenda
          </span>
        </Link>
      </div>

      {!rienABientot && (
        <section aria-labelledby="titre-bientot" className="mt-7 px-3">
          <h2 id="titre-bientot" className="flex items-center gap-2 px-2 pb-3 text-[1.25rem]">
            Bientôt
            <span className="bulle">{rappels.length + aEntretenir.length + questions.length}</span>
          </h2>
          <div className="grid gap-2.5">
            {evenements && (
              <div className="grid gap-2.5 empty:hidden">
                <QuestionsEnAttente evenements={evenements} appliquer={appliquer} recharger={() => void recharger()} />
              </div>
            )}
            {rappels.map((o) => (
              <Link key={`${o.evenement.id}-${o.le}`} to="/agenda" className="block rounded-[var(--rayon)]">
                <CarteEvenement occurrence={o} avecDate />
              </Link>
            ))}
            {aEntretenir.map((e) => {
              const c = categorieEntretien(e.categorie)
              return (
                <Link key={e.id} to="/entretien" className="carte flex items-start gap-3 px-3.5 py-3 active:scale-[0.99]">
                  <span className="grid size-11 shrink-0 place-items-center rounded-[0.9rem] bg-[var(--abricot-doux)]">
                    <c.icone size={20} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5 font-semibold">
                      <BellRing size={15} className="shrink-0 text-retard" /> {e.titre}
                    </span>
                    <span className="mt-0.5 block text-[0.9rem] text-encre-2">
                      {e.prochaine && e.prochaine < jour ? 'En retard. ' : `${majuscule(delai(e.prochaine ?? ''))}. `}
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
