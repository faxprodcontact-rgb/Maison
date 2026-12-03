import { ChevronDown, Plus, Repeat } from 'lucide-react'
import { type FormEvent, type ReactNode, useMemo, useState } from 'react'
import { euros, lireMontant } from '../lib/categories'
import { aujourdhui, jourAvecAnnee, majuscule, nomMois } from '../lib/dates'
import { useFoyer } from '../lib/foyer'
import {
  bilanDuMois,
  bilanRegulier,
  chaine,
  compteDans,
  decalerMois,
  historique,
  moisDe,
  premierJour,
  remplacees,
} from '../lib/mensuel'
import { table } from '../lib/supabase'
import type { LigneMensuelle } from '../lib/types'
import { useLive } from '../lib/useLive'
import { CombienVerser } from './CombienVerser'
import { Sheet } from './Sheet'
import { useToast } from './Toast'
import { BoutonAjouter, Champ, Chargement, Choix, Erreur, Groupe, Liste, Pastille, Section } from './ui'

/** '2026-12' → « décembre 2026 » */
function libelleMois(mois: string): string {
  const [annee, m] = mois.split('-').map(Number)
  return nomMois(annee, m - 1)
}

/** « de décembre 2026 », « d’octobre 2026 » */
function deMois(mois: string): string {
  const nom = libelleMois(mois)
  return /^[aeiouyàâéèêîôû]/i.test(nom) ? `d’${nom}` : `de ${nom}`
}

/** « +12,50 € », « −8,00 € », « 0,00 € » */
function signe(montant: number): string {
  if (montant > 0) return `+${euros(montant)}`
  if (montant < 0) return `−${euros(-montant)}`
  return euros(0)
}

/**
 * Budget → Mensuel : les abonnements et charges payés chaque mois, l'argent versé sur le compte
 * (chaque mois ou une seule fois), ce qui reste chaque mois et le rab cumulé depuis le début.
 */
export function OngletMensuel() {
  const [edition, setEdition] = useState<Partial<LigneMensuelle> | null>(null)
  const [voirHistorique, setVoirHistorique] = useState(false)
  const [voirArretees, setVoirArretees] = useState(false)
  const { lignes, erreur, recharger } = useLive<LigneMensuelle>('mensuel', () =>
    table('mensuel').select('*').order('montant', { ascending: false }).order('cree_le'),
  )
  const moisCourant = moisDe(aujourdhui())

  const vue = useMemo(() => {
    const toutes = lignes ?? []
    const cachees = remplacees(toutes)
    const enCours = toutes.filter((l) => l.frequence === 'mensuel' && compteDans(l, moisCourant))
    const ponctuels = toutes.filter((l) => l.frequence === 'ponctuel').sort((a, b) => b.debut.localeCompare(a.debut))
    const mois = historique(toutes, moisCourant)
    return {
      depenses: enCours.filter((l) => l.sens === 'depense'),
      versements: enCours.filter((l) => l.sens === 'revenu'),
      ponctuels,
      arretees: toutes.filter(
        (l) => l.frequence === 'mensuel' && l.fin !== null && moisDe(l.fin) < moisCourant && !cachees.has(l.id),
      ),
      regulier: bilanRegulier(toutes, moisCourant),
      enPlusCeMois: bilanDuMois(ponctuels, moisCourant).verse,
      mois,
      cumul: mois.at(-1)?.cumul ?? 0,
      depart: mois[0]?.mois ?? null,
    }
  }, [lignes, moisCourant])

  const { regulier } = vue
  const vide = lignes !== null && lignes.length === 0
  const nomMoisCourant = libelleMois(moisCourant).split(' ')[0]

  return (
    <>
      {erreur && <Erreur message={erreur} />}
      {!lignes && !erreur && <Chargement />}

      {lignes && (
        <div className="mx-3 rounded-[1.6rem] bg-encre p-5 text-fond">
          <p className="flex items-center gap-2 font-semibold opacity-80">
            <Repeat size={17} /> Dépenses et revenus mensuels
          </p>
          <p className="nombre mt-3 text-[2.8rem] leading-none font-bold tracking-tight" style={{ fontStretch: '85%' }}>
            {signe(regulier.reste)}
          </p>
          {vide ? (
            <p className="mt-3 leading-snug opacity-75">
              Notez vos abonnements et ce que vous versez sur le compte : vous verrez si ça suffit, ce qui reste chaque
              mois, et le rab qui s’additionne mois après mois.
            </p>
          ) : (
            <>
              <p className="mt-2 opacity-75">
                {regulier.reste >= 0 ? 'de rab chaque mois' : 'manquent chaque mois : ce que vous versez ne suffit pas'}
              </p>
              {vue.enPlusCeMois > 0 && (
                <p className="mt-1 opacity-75">
                  et <span className="nombre font-semibold">{euros(vue.enPlusCeMois)}</span> versés en plus en {nomMoisCourant}
                </p>
              )}
              <Jauge verse={regulier.verse} depense={regulier.depense} />
              <p className="mt-2.5 text-[0.9rem] opacity-80">
                <span className="nombre font-semibold">{euros(regulier.depense)}</span> de dépenses sur{' '}
                <span className="nombre font-semibold">{euros(regulier.verse)}</span> versés chaque mois
              </p>
            </>
          )}

          {vue.depart && (
            <div className="mt-5 flex items-center gap-3 rounded-2xl bg-fond/10 px-3.5 py-3">
              <p className="flex-1 leading-snug">
                <span className="block text-[0.9rem] opacity-75">Rab cumulé depuis {libelleMois(vue.depart)}</span>
                <span className="nombre text-[1.35rem] font-bold">{signe(vue.cumul)}</span>
              </p>
              <button
                type="button"
                className="shrink-0 rounded-full bg-fond px-3.5 py-2 text-[0.88rem] font-bold text-encre"
                onClick={() => setVoirHistorique((v) => !v)}
                aria-expanded={voirHistorique}
              >
                {voirHistorique ? 'Masquer' : 'Mois par mois'}
              </button>
            </div>
          )}
        </div>
      )}

      {lignes && voirHistorique && vue.mois.length > 0 && (
        <Section titre="Mois par mois">
          <Liste>
            {[...vue.mois].reverse().map((b) => (
              <li key={b.mois} className="flex items-center gap-3 px-4 py-3">
                <span className="min-w-0 flex-1">
                  <span className="block">{majuscule(libelleMois(b.mois))}</span>
                  <span className="mt-0.5 block text-[0.85rem] text-encre-2">
                    <span className="nombre">{euros(b.verse)}</span> versés, <span className="nombre">{euros(b.depense)}</span> de dépenses
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className={`nombre block font-semibold ${b.reste < 0 ? 'text-retard' : ''}`}>{signe(b.reste)}</span>
                  <span className="nombre block text-[0.85rem] text-encre-2">cumul {signe(b.cumul)}</span>
                </span>
              </li>
            ))}
          </Liste>
        </Section>
      )}

      {lignes && (
        <>
          <Section titre="Abonnements et charges" apres={<Total montant={regulier.depense} />}>
            <Liste>
              {vue.depenses.map((l) => (
                <LigneListe key={l.id} ligne={l} ouvrir={() => setEdition(l)} />
              ))}
              <AjouterLigne onClick={() => setEdition({ sens: 'depense', frequence: 'mensuel' })}>
                Ajouter un abonnement ou une charge
              </AjouterLigne>
            </Liste>
          </Section>

          <Section titre="Versé chaque mois" apres={<Total montant={regulier.verse} />}>
            <Liste>
              {vue.versements.map((l) => (
                <LigneListe key={l.id} ligne={l} ouvrir={() => setEdition(l)} />
              ))}
              <AjouterLigne onClick={() => setEdition({ sens: 'revenu', frequence: 'mensuel' })}>
                Ajouter un versement
              </AjouterLigne>
            </Liste>
          </Section>

          {regulier.depense > 0 && <CombienVerser lignes={lignes} mois={moisCourant} />}

          {vue.ponctuels.length > 0 && (
            <Section titre="Versements ponctuels">
              <Liste>
                {vue.ponctuels.map((l) => (
                  <LigneListe key={l.id} ligne={l} ouvrir={() => setEdition(l)} />
                ))}
              </Liste>
            </Section>
          )}

          {vue.arretees.length > 0 && (
            <div className="mt-6 px-3">
              <button
                type="button"
                onClick={() => setVoirArretees((v) => !v)}
                aria-expanded={voirArretees}
                className="flex items-center gap-1.5 px-2 font-semibold text-encre-2"
              >
                <ChevronDown size={18} className={voirArretees ? 'rotate-180' : ''} /> Arrêtés ({vue.arretees.length})
              </button>
              {voirArretees && (
                <div className="mt-3 -mx-3 opacity-70">
                  <Liste>
                    {vue.arretees.map((l) => (
                      <LigneListe key={l.id} ligne={l} ouvrir={() => setEdition(l)} />
                    ))}
                  </Liste>
                </div>
              )}
            </div>
          )}
        </>
      )}

      <BoutonAjouter libelle="Ajouter au mensuel" onClick={() => setEdition({ sens: 'depense', frequence: 'mensuel' })} />

      <Sheet
        ouvert={edition !== null}
        fermer={() => setEdition(null)}
        titre={!edition?.id ? 'Ajouter au mensuel' : (edition.titre ?? 'Modifier')}
      >
        {edition &&
          (edition.id && edition.fin && moisDe(edition.fin) < moisCourant ? (
            <FicheArretee
              key={edition.id}
              ligne={edition as LigneMensuelle}
              lignes={lignes ?? []}
              fini={() => setEdition(null)}
              recharger={() => void recharger()}
            />
          ) : (
            <FormulaireMensuel
              key={edition.id ?? `nouveau-${edition.sens}`}
              ligne={edition}
              lignes={lignes ?? []}
              fini={() => setEdition(null)}
              recharger={() => void recharger()}
            />
          ))}
      </Sheet>
    </>
  )
}

function Total({ montant }: { montant: number }) {
  return (
    <span className="nombre text-[0.95rem] font-semibold">
      {euros(montant)}
      <span className="font-normal text-encre-2"> / mois</span>
    </span>
  )
}

/** Ce qui part chaque mois par rapport à ce qui est versé : la partie claire est le rab, la rouge ce qui manque. */
function Jauge({ verse, depense }: { verse: number; depense: number }) {
  const max = Math.max(verse, depense)
  if (max === 0) return null
  const description =
    verse === 0
      ? 'Rien n’est versé pour couvrir les dépenses.'
      : `Les dépenses mensuelles utilisent ${Math.round((depense / verse) * 100)} % de ce qui est versé.`
  return (
    <div className="mt-5 flex h-2 gap-0.5" role="img" aria-label={description}>
      {verse >= depense ? (
        <>
          {depense > 0 && <span className="h-full rounded-full bg-fond" style={{ width: `${(depense / max) * 100}%` }} />}
          {verse > depense && <span className="h-full flex-1 rounded-full bg-fond/30" />}
        </>
      ) : (
        <>
          {verse > 0 && <span className="h-full rounded-full bg-fond" style={{ width: `${(verse / max) * 100}%` }} />}
          <span className="h-full flex-1 rounded-full bg-retard" />
        </>
      )}
    </div>
  )
}

function LigneListe({ ligne: l, ouvrir }: { ligne: LigneMensuelle; ouvrir: () => void }) {
  const { membre } = useFoyer()
  const moisCourant = moisDe(aujourdhui())
  const prenom = l.qui ? (membre(l.qui)?.prenom ?? '?') : null
  const details: string[] = []
  if (l.frequence === 'ponctuel') details.push(majuscule(jourAvecAnnee(l.debut)), prenom ?? 'À deux')
  else if (l.sens === 'revenu') details.push(prenom ? `Versé par ${prenom}` : 'Versé à deux')
  else details.push(prenom ? `Payé par ${prenom}` : 'Payé à deux')
  if (l.frequence === 'mensuel' && l.fin) {
    details.push(
      moisDe(l.fin) === moisCourant ? `Dernier mois : ${libelleMois(moisCourant)}` : `Arrêté après ${libelleMois(moisDe(l.fin))}`,
    )
  }
  return (
    <li>
      <button type="button" className="flex w-full items-center gap-3 px-4 py-3 text-left" onClick={ouvrir}>
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-surface-2">
          {l.sens === 'revenu' ? <Pastille cle={l.qui} taille={20} decoratif /> : <Repeat size={18} />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[1.02rem]">{l.titre}</span>
          {details.length > 0 && (
            <span className="mt-0.5 flex items-center gap-1.5 text-[0.85rem] text-encre-2">
              {l.sens === 'depense' && <Pastille cle={l.qui} taille={16} decoratif />}
              <span className="min-w-0">{details.join(' · ')}</span>
            </span>
          )}
        </span>
        <span className="nombre font-semibold">{euros(Number(l.montant))}</span>
      </button>
    </li>
  )
}

function AjouterLigne({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <li>
      <button type="button" className="flex w-full items-center gap-3 px-4 py-3 text-left font-semibold text-encre-2" onClick={onClick}>
        <span className="grid size-10 shrink-0 place-items-center rounded-full border-2 border-dashed border-trait">
          <Plus size={18} />
        </span>
        {children}
      </button>
    </li>
  )
}

/** Deux appuis pour effacer une ligne de tous les mois, y compris les mois passés. */
function SupprimerCompletement({ supprimer }: { supprimer: () => void }) {
  const [confirmer, setConfirmer] = useState(false)
  return (
    <button
      type="button"
      className={`mt-4 w-full text-center text-[0.9rem] font-semibold ${confirmer ? 'text-retard' : 'text-encre-2 underline underline-offset-4'}`}
      onClick={() => (confirmer ? supprimer() : setConfirmer(true))}
    >
      {confirmer ? 'Confirmer : effacer aussi des mois passés (le rab cumulé sera recalculé)' : 'Supprimer complètement, mois passés compris'}
    </button>
  )
}

function FormulaireMensuel({
  ligne,
  lignes,
  fini,
  recharger,
}: {
  ligne: Partial<LigneMensuelle>
  lignes: LigneMensuelle[]
  fini: () => void
  recharger: () => void
}) {
  const { moi, membres } = useFoyer()
  const toast = useToast()
  const moisCourant = moisDe(aujourdhui())
  const existante = Boolean(ligne.id)
  const [sens, setSens] = useState<LigneMensuelle['sens']>(ligne.sens ?? 'depense')
  const [frequence, setFrequence] = useState<LigneMensuelle['frequence']>(ligne.frequence ?? 'mensuel')
  const [montant, setMontant] = useState(ligne.montant ? String(ligne.montant).replace('.', ',') : '')
  const [titre, setTitre] = useState(ligne.titre ?? '')
  const [qui, setQui] = useState(ligne.qui ?? '')
  const [moisDebut, setMoisDebut] = useState(ligne.debut && ligne.frequence === 'mensuel' ? moisDe(ligne.debut) : moisCourant)
  const [date, setDate] = useState(ligne.debut && ligne.frequence === 'ponctuel' ? ligne.debut : aujourdhui())

  const valeur = lireMontant(montant)
  const mensuel = frequence === 'mensuel'
  const depense = sens === 'depense'
  const debutChoisi = moisDebut && moisDebut <= moisCourant ? moisDebut : moisCourant
  // Déjà comptée des mois passés : on l'arrête au lieu de l'effacer, et un nouveau montant ne réécrit pas le passé
  const aUnPasse = existante && mensuel && Boolean(ligne.debut && (moisDe(ligne.debut) < moisCourant || ligne.suite_de))
  const finCeMois = Boolean(ligne.fin && moisDe(ligne.fin) === moisCourant)
  const garderLePasse = existante && mensuel && valeur !== null && valeur !== Number(ligne.montant) && debutChoisi < moisCourant
  const nomMoisCourant = libelleMois(moisCourant)

  async function enregistrer(e: FormEvent) {
    e.preventDefault()
    if (valeur === null || !titre.trim()) return
    const donnees = {
      sens,
      frequence,
      montant: valeur,
      titre: majuscule(titre.trim()),
      qui: qui || null,
      debut: mensuel ? premierJour(debutChoisi) : date || aujourdhui(),
    }
    fini()
    if (!ligne.id) {
      const { error } = await table('mensuel').insert({ ...donnees, cree_par: moi.cle })
      if (error) toast(`Non enregistré : ${error.message}`)
      else toast(`${depense ? 'Abonnement' : 'Versement'} de ${euros(valeur)} ajouté.`)
    } else if (garderLePasse) {
      // Nouvelle ligne à partir de ce mois-ci, l'ancienne s'arrête le mois dernier avec l'ancien montant
      const { data: suite, error } = await table('mensuel')
        .insert({ ...donnees, debut: premierJour(moisCourant), fin: ligne.fin ?? null, suite_de: ligne.id, cree_par: moi.cle })
        .select('id')
        .single()
      if (error || !suite) {
        toast(`Non enregistré : ${error?.message ?? 'erreur inconnue'}`)
      } else {
        const { error: erreurAncienne } = await table('mensuel')
          .update({ titre: donnees.titre, qui: donnees.qui, debut: donnees.debut, fin: premierJour(decalerMois(moisCourant, -1)) })
          .eq('id', ligne.id)
        if (erreurAncienne) {
          await table('mensuel').delete().eq('id', (suite as { id: string }).id)
          toast(`Non enregistré : ${erreurAncienne.message}`)
        } else toast(`Nouveau montant compté à partir ${deMois(moisCourant)}.`)
      }
    } else {
      const { error } = await table('mensuel').update(donnees).eq('id', ligne.id)
      if (error) toast(`Non enregistré : ${error.message}`)
    }
    recharger()
  }

  async function changerFin(fin: string | null, message: string) {
    if (!ligne.id) return
    fini()
    const { error } = await table('mensuel').update({ fin }).eq('id', ligne.id)
    if (error) toast(`Non enregistré : ${error.message}`)
    else toast(message)
    recharger()
  }

  async function supprimer(ids: string[]) {
    fini()
    const { error } = await table('mensuel').delete().in('id', ids)
    if (error) toast(`Suppression impossible : ${error.message}`)
    else toast('Supprimé.')
    recharger()
  }

  return (
    <form onSubmit={(e) => void enregistrer(e)}>
      {!existante && (
        <Groupe etiquette="Quoi ?">
          <Choix
            etiquette="Quoi ?"
            valeur={sens}
            changer={setSens}
            options={[
              { valeur: 'depense', libelle: 'Abonnement ou charge' },
              { valeur: 'revenu', libelle: 'Argent versé sur le compte' },
            ]}
          />
        </Groupe>
      )}

      <label className="mb-5 block">
        <span className="mb-2 block text-[0.9rem] font-semibold text-encre-2">
          {depense ? 'Montant par mois' : mensuel ? 'Montant versé chaque mois' : 'Montant versé'}
        </span>
        <span className="flex items-baseline gap-2 border-b-2 border-trait focus-within:border-encre">
          <input
            className="nombre w-full bg-transparent py-1 text-[2.6rem] font-bold tracking-tight outline-none placeholder:text-encre-3"
            inputMode="decimal"
            placeholder="0,00"
            value={montant}
            onChange={(e) => setMontant(e.target.value.replace(/[^\d.,]/g, ''))}
            autoFocus={!existante}
            required
          />
          <span className="text-[1.8rem] font-semibold text-encre-2">€</span>
        </span>
        {garderLePasse && (
          <span className="mt-1.5 block text-[0.85rem] text-encre-3">
            Compté à partir {deMois(moisCourant)}. Les mois passés gardent l’ancien montant ({euros(Number(ligne.montant))}).
          </span>
        )}
      </label>

      <Champ etiquette="Nom">
        <input
          className="champ"
          value={titre}
          onChange={(e) => setTitre(e.target.value)}
          placeholder={depense ? 'Ex. Netflix, assurance habitation, électricité' : 'Ex. Virement de Simon, salaire'}
          maxLength={80}
          required
        />
      </Champ>

      {!depense && (
        <>
          {!existante && (
            <Groupe etiquette="Quand ?">
              <Choix
                etiquette="Quand ?"
                valeur={frequence}
                changer={setFrequence}
                options={[
                  { valeur: 'mensuel', libelle: 'Tous les mois' },
                  { valeur: 'ponctuel', libelle: 'Une seule fois' },
                ]}
              />
            </Groupe>
          )}
        </>
      )}

      <Groupe etiquette={depense ? 'Qui paie ?' : 'Qui le verse ?'}>
        <Choix
          etiquette={depense ? 'Qui paie ?' : 'Qui le verse ?'}
          valeur={qui}
          changer={setQui}
          options={[
            { valeur: '', libelle: <><Pastille cle={null} taille={18} decoratif /> Nous deux</> },
            ...membres.map((m) => ({ valeur: m.cle, libelle: <><Pastille cle={m.cle} taille={18} decoratif /> {m.prenom}</> })),
          ]}
        />
      </Groupe>

      {mensuel && !ligne.suite_de && (
        <Champ etiquette="Compté à partir de" aide={!existante && 'Laissez ce mois-ci si vous commencez le suivi maintenant.'}>
          <input
            type="month"
            className="champ"
            value={moisDebut}
            max={moisCourant}
            onChange={(e) => setMoisDebut(e.target.value)}
          />
        </Champ>
      )}
      {!mensuel && (
        <Champ etiquette="Date du versement">
          <input type="date" className="champ" value={date} max={aujourdhui()} onChange={(e) => setDate(e.target.value)} />
        </Champ>
      )}

      {existante && mensuel && finCeMois && (
        <button
          type="button"
          className="bouton bouton-secondaire mb-3 w-full"
          onClick={() => void changerFin(null, 'Continue les mois suivants.')}
        >
          Continuer après {nomMoisCourant}
        </button>
      )}
      {existante && mensuel && !finCeMois && aUnPasse && (
        <>
          <button
            type="button"
            className="bouton bouton-secondaire w-full"
            onClick={() => void changerFin(premierJour(moisCourant), `Plus compté après ${nomMoisCourant}.`)}
          >
            Arrêter après {nomMoisCourant}
          </button>
          <p className="mt-1.5 mb-4 text-[0.85rem] text-encre-3">
            {depense ? 'Résilié ? ' : ''}Compté jusqu’à la fin de ce mois, plus ensuite. Les mois passés ne changent pas.
          </p>
        </>
      )}

      <div className="mt-2 flex gap-3">
        {existante && ligne.id && (!mensuel || !aUnPasse) && !finCeMois && (
          <button type="button" className="bouton bouton-danger" onClick={() => void supprimer([ligne.id!])}>
            Supprimer
          </button>
        )}
        <button type="submit" className="bouton bouton-principal flex-1" disabled={valeur === null || !titre.trim()}>
          {existante ? 'Enregistrer' : 'Ajouter'}
        </button>
      </div>

      {existante && mensuel && (aUnPasse || finCeMois) && (
        <SupprimerCompletement supprimer={() => void supprimer(chaine(lignes, ligne as LigneMensuelle))} />
      )}
    </form>
  )
}

/** Une ligne arrêtée : on peut la reprendre à partir de ce mois-ci, ou l'effacer de tous les mois. */
function FicheArretee({
  ligne,
  lignes,
  fini,
  recharger,
}: {
  ligne: LigneMensuelle
  lignes: LigneMensuelle[]
  fini: () => void
  recharger: () => void
}) {
  const { moi, membre } = useFoyer()
  const toast = useToast()
  const moisCourant = moisDe(aujourdhui())
  const debut = moisDe(ligne.debut)
  const fin = moisDe(ligne.fin ?? ligne.debut)

  async function reprendre() {
    fini()
    const { error } = await table('mensuel').insert({
      sens: ligne.sens,
      frequence: 'mensuel',
      titre: ligne.titre,
      montant: ligne.montant,
      qui: ligne.qui,
      debut: premierJour(moisCourant),
      suite_de: ligne.id,
      cree_par: moi.cle,
    })
    if (error) toast(`Non enregistré : ${error.message}`)
    else toast(`Compté de nouveau à partir ${deMois(moisCourant)}.`)
    recharger()
  }

  async function supprimer() {
    fini()
    const { error } = await table('mensuel').delete().in('id', chaine(lignes, ligne))
    if (error) toast(`Suppression impossible : ${error.message}`)
    else toast('Supprimé.')
    recharger()
  }

  return (
    <div>
      <p className="nombre text-[2.2rem] font-bold tracking-tight">
        {euros(Number(ligne.montant))}
        <span className="text-[1rem] font-semibold text-encre-2"> / mois</span>
      </p>
      <p className="mt-2 mb-6 text-encre-2">
        {ligne.sens === 'revenu'
          ? `${ligne.qui ? `Versé par ${membre(ligne.qui)?.prenom}` : 'Versé à deux'}. `
          : `${ligne.qui ? `Payé par ${membre(ligne.qui)?.prenom}` : 'Payé à deux'}. `}
        {debut === fin ? `Compté seulement en ${libelleMois(debut)}` : `Compté ${deMois(debut)} à ${libelleMois(fin)}`}, et ça reste
        dans le rab cumulé.
      </p>
      <button type="button" className="bouton bouton-principal w-full" onClick={() => void reprendre()}>
        Reprendre à partir {deMois(moisCourant)}
      </button>
      <SupprimerCompletement supprimer={() => void supprimer()} />
    </div>
  )
}
