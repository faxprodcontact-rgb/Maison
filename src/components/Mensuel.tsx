import { ChevronDown, Landmark, Plus, Receipt, Repeat } from 'lucide-react'
import { type FormEvent, type ReactNode, useMemo, useState } from 'react'
import { euros, lireMontant } from '../lib/categories'
import { aujourdhui, jourAvecAnnee, jourComplet, majuscule, nomMois } from '../lib/dates'
import { useFoyer } from '../lib/foyer'
import {
  type AVerifier,
  aVerifier,
  bilanDuMois,
  bilanRegulier,
  chaine,
  compteDans,
  dateDansLeMois,
  decalerMois,
  historique,
  moisDe,
  mouvementsDepuis,
  premierJour,
  remplacees,
  soldeAttendu,
  soldeAu,
} from '../lib/mensuel'
import { table } from '../lib/supabase'
import type { LigneMensuelle, ReleveCompte } from '../lib/types'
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

/** « le 1er », « le 15 » */
function leJour(jour: number): string {
  return jour === 1 ? 'le 1er' : `le ${jour}`
}

/** « samedi 5 » ; avec le mois s'il n'est pas celui d'aujourd'hui */
function jourEtMois(date: string): string {
  const jour = jourComplet(date)
  return moisDe(date) === moisDe(aujourdhui()) ? jour.split(' ').slice(0, 2).join(' ') : jour
}

/** « 1 103,86 € », « −12,40 € » */
function montantSigne(montant: number): string {
  return montant < 0 ? `−${euros(-montant)}` : euros(montant)
}

/** « 1103,86 », « -12,4 » ou « −12,4 » → nombre (zéro et négatif permis) ; null si invalide */
function lireSolde(texte: string): number | null {
  const t = texte.replace(/\s/g, '').replace('€', '').replace('−', '-').replace(',', '.')
  if (t === '' || t === '-' || t === '.') return null
  const n = Number(t)
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null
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
  const [voirAVenir, setVoirAVenir] = useState(false)
  const [voirAnciennes, setVoirAnciennes] = useState(false)
  const [soldeOuvert, setSoldeOuvert] = useState(false)
  const { membre } = useFoyer()
  const { lignes, erreur, recharger } = useLive<LigneMensuelle>('mensuel', () =>
    table('mensuel').select('*').order('montant', { ascending: false }).order('cree_le'),
  )
  const { lignes: releves } = useLive<ReleveCompte>('compte', () =>
    table('compte').select('*').order('le', { ascending: false }).order('cree_le', { ascending: false }).limit(1),
  )
  const auj = aujourdhui()
  const moisCourant = moisDe(auj)
  const finDuMois = dateDansLeMois(moisCourant, 31)
  const releve = releves?.[0] ?? null

  const vue = useMemo(() => {
    const toutes = lignes ?? []
    const cachees = remplacees(toutes)
    const enCours = toutes.filter((l) => l.frequence === 'mensuel' && compteDans(l, moisCourant))
    const ponctuels = toutes.filter((l) => l.frequence === 'ponctuel').sort((a, b) => b.debut.localeCompare(a.debut))
    const supplementaires = ponctuels.filter((l) => l.sens === 'depense')
    const mois = historique(toutes, moisCourant)
    return {
      depenses: enCours.filter((l) => l.sens === 'depense'),
      versements: enCours.filter((l) => l.sens === 'revenu'),
      versementsPonctuels: ponctuels.filter((l) => l.sens === 'revenu'),
      supCeMois: supplementaires.filter((l) => moisDe(l.debut) === moisCourant),
      supAnciennes: supplementaires.filter((l) => moisDe(l.debut) < moisCourant),
      supTotalCeMois: bilanDuMois(supplementaires, moisCourant).depense,
      arretees: toutes.filter(
        (l) => l.frequence === 'mensuel' && l.fin !== null && moisDe(l.fin) < moisCourant && !cachees.has(l.id),
      ),
      regulier: bilanRegulier(toutes, moisCourant),
      enPlusCeMois: bilanDuMois(ponctuels, moisCourant).verse,
      mois,
      cumul: mois.at(-1)?.cumul ?? 0,
      depart: mois[0]?.mois ?? null,
      solde: releve ? soldeAu(toutes, releve, auj) : null,
      soldeFinDuMois: releve ? soldeAu(toutes, releve, finDuMois) : null,
      aVenir: releve ? mouvementsDepuis(toutes, releve, finDuMois).filter((m) => m.le > auj) : [],
    }
  }, [lignes, moisCourant, releve, auj, finDuMois])

  const { regulier } = vue
  const vide = lignes !== null && lignes.length === 0
  const auteurReleve = releve?.cree_par ? membre(releve.cree_par)?.prenom : undefined
  const nomMoisCourant = libelleMois(moisCourant).split(' ')[0]

  return (
    <>
      {erreur && <Erreur message={erreur} />}
      {!lignes && !erreur && <Chargement />}

      {lignes && (
        <div className="vedette mx-3 p-5">
          <div className="flex items-center gap-2">
            <p className="flex flex-1 items-center gap-2 font-bold opacity-85">
              <Landmark size={18} /> Compte commun
            </p>
            {releve && (
              <button type="button" className="bouton-pilule shrink-0" onClick={() => setSoldeOuvert(true)}>
                Mettre à jour
              </button>
            )}
          </div>
          {vue.solde !== null && releve ? (
            <>
              <p className={`chiffre mt-3 text-[3.1rem] ${vue.solde < 0 ? 'text-retard' : ''}`}>{montantSigne(vue.solde)}</p>
              <p className="mt-2 flex flex-wrap items-baseline gap-x-2 font-semibold">
                <span className="opacity-85">
                  Prévu fin {nomMoisCourant} : <span className="nombre font-extrabold">{montantSigne(vue.soldeFinDuMois ?? 0)}</span>
                </span>
                {vue.aVenir.length > 0 && (
                  <button
                    type="button"
                    className="text-[0.9rem] font-extrabold underline underline-offset-4"
                    onClick={() => setVoirAVenir((v) => !v)}
                    aria-expanded={voirAVenir}
                  >
                    {voirAVenir ? 'Masquer' : 'Voir le détail'}
                  </button>
                )}
              </p>
              <p className="mt-1 text-[0.85rem] font-semibold opacity-65">
                Saisi {releve.le === auj ? 'aujourd’hui' : `le ${jourAvecAnnee(releve.le)}`}
                {auteurReleve ? ` par ${auteurReleve}` : ''}
              </p>
            </>
          ) : (
            releves && (
              <>
                <p className="mt-3 leading-snug opacity-80">
                  Indiquez combien il y a sur le compte aujourd’hui : l’app le tient ensuite à jour à chaque versement et
                  chaque prélèvement, à sa date.
                </p>
                <button type="button" className="bouton-pilule mt-4" onClick={() => setSoldeOuvert(true)}>
                  Indiquer le solde
                </button>
              </>
            )
          )}

          <div className="mt-5 border-t-2 border-current/15 pt-4">
            {vide ? (
              <p className="leading-snug opacity-75">
                Notez vos abonnements et ce que vous versez sur le compte, avec leur date : vous verrez si ça suffit, ce
                qui reste chaque mois, et le rab qui s’additionne mois après mois.
              </p>
            ) : (
              <>
                <p className="flex items-baseline justify-between gap-3">
                  <span className="font-bold opacity-85">{regulier.reste >= 0 ? 'Rab chaque mois' : 'Il manque chaque mois'}</span>
                  <span className={`chiffre text-[1.6rem] ${regulier.reste < 0 ? 'text-retard' : ''}`}>{signe(regulier.reste)}</span>
                </p>
                <Jauge verse={regulier.verse} depense={regulier.depense} />
                <p className="mt-2 text-[0.88rem] font-semibold opacity-75">
                  <span className="nombre">{euros(regulier.depense)}</span> d’abonnements pour{' '}
                  <span className="nombre">{euros(regulier.verse)}</span> versés
                  {regulier.reste < 0 && ' : ça ne suffit pas'}
                </p>
              </>
            )}
          </div>

          {vue.depart && (
            <div className="mt-5 flex items-center gap-3 rounded-[1.1rem] bg-current/10 px-3.5 py-3">
              <p className="flex-1 leading-snug">
                <span className="block text-[0.9rem] font-semibold opacity-80">Rab cumulé depuis {libelleMois(vue.depart)}</span>
                <span className="chiffre text-[1.5rem]">{signe(vue.cumul)}</span>
              </p>
              <button
                type="button"
                className="bouton-pilule shrink-0"
                onClick={() => setVoirHistorique((v) => !v)}
                aria-expanded={voirHistorique}
              >
                {voirHistorique ? 'Masquer' : 'Mois par mois'}
              </button>
            </div>
          )}
        </div>
      )}

      {lignes && voirAVenir && vue.aVenir.length > 0 && (
        <Section titre={`D’ici fin ${nomMoisCourant}`}>
          <Liste>
            {vue.aVenir.map((m) => (
              <li key={`${m.ligne.id}-${m.prevu}`} className="flex items-center gap-3 px-4 py-3">
                <span className="chiffre grid size-11 shrink-0 place-items-center rounded-[0.9rem] bg-zone-doux text-[1.15rem]">
                  {Number(m.le.slice(8))}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-bold">{m.ligne.titre}</span>
                  {m.prevu !== m.le && (
                    <span className="block text-[0.85rem] text-encre-2">En attente, prévu {jourEtMois(m.prevu)}</span>
                  )}
                </span>
                <span className={`nombre shrink-0 font-extrabold ${m.montant > 0 ? 'text-ok' : ''}`}>{signe(m.montant)}</span>
              </li>
            ))}
          </Liste>
        </Section>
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
          <Section
            titre="Dépenses supplémentaires"
            compte={vue.supCeMois.length}
            repli={{ id: 'mensuel-supplementaires', ouvert: true }}
            apres={<Total montant={vue.supTotalCeMois} suffixe={nomMoisCourant} />}
          >
            <Liste>
              {vue.supCeMois.map((l) => (
                <LigneListe key={l.id} ligne={l} ouvrir={() => setEdition(l)} />
              ))}
              {voirAnciennes &&
                vue.supAnciennes.map((l) => <LigneListe key={l.id} ligne={l} ouvrir={() => setEdition(l)} />)}
              <AjouterLigne onClick={() => setEdition({ sens: 'depense', frequence: 'ponctuel' })}>
                Ajouter une dépense
              </AjouterLigne>
            </Liste>
            {vue.supAnciennes.length > 0 && (
              <button
                type="button"
                onClick={() => setVoirAnciennes((v) => !v)}
                aria-expanded={voirAnciennes}
                className="mt-3 flex items-center gap-1.5 px-5 text-[0.92rem] font-bold text-encre-2"
              >
                <ChevronDown size={17} className={voirAnciennes ? 'rotate-180' : ''} />
                {voirAnciennes ? 'Masquer les mois précédents' : `Mois précédents (${vue.supAnciennes.length})`}
              </button>
            )}
          </Section>

          <Section
            titre="Abonnements"
            compte={vue.depenses.length}
            repli={{ id: 'mensuel-abonnements', ouvert: false }}
            apres={<Total montant={regulier.depense} />}
          >
            <Liste>
              {vue.depenses.map((l) => (
                <LigneListe key={l.id} ligne={l} ouvrir={() => setEdition(l)} />
              ))}
              <AjouterLigne onClick={() => setEdition({ sens: 'depense', frequence: 'mensuel' })}>
                Ajouter un abonnement ou une charge
              </AjouterLigne>
            </Liste>
          </Section>

          <Section
            titre="Versé chaque mois"
            compte={vue.versements.length}
            repli={{ id: 'mensuel-versements', ouvert: false }}
            apres={<Total montant={regulier.verse} />}
          >
            <Liste>
              {vue.versements.map((l) => (
                <LigneListe key={l.id} ligne={l} ouvrir={() => setEdition(l)} />
              ))}
              <AjouterLigne onClick={() => setEdition({ sens: 'revenu', frequence: 'mensuel' })}>
                Ajouter un versement
              </AjouterLigne>
            </Liste>
          </Section>

          {vue.versementsPonctuels.length > 0 && (
            <Section
              titre="Versements ponctuels"
              compte={vue.versementsPonctuels.length}
              repli={{ id: 'mensuel-ponctuels', ouvert: false }}
            >
              <Liste>
                {vue.versementsPonctuels.map((l) => (
                  <LigneListe key={l.id} ligne={l} ouvrir={() => setEdition(l)} />
                ))}
              </Liste>
            </Section>
          )}

          {regulier.depense > 0 && <CombienVerser lignes={lignes} mois={moisCourant} />}

          {vue.arretees.length > 0 && (
            <Section titre="Arrêtés" compte={vue.arretees.length} repli={{ id: 'mensuel-arretes', ouvert: false }}>
              <div className="opacity-75">
                <Liste>
                  {vue.arretees.map((l) => (
                    <LigneListe key={l.id} ligne={l} ouvrir={() => setEdition(l)} />
                  ))}
                </Liste>
              </div>
            </Section>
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
              key={edition.id ?? `nouveau-${edition.sens}-${edition.frequence}`}
              ligne={edition}
              lignes={lignes ?? []}
              fini={() => setEdition(null)}
              recharger={() => void recharger()}
            />
          ))}
      </Sheet>

      <Sheet ouvert={soldeOuvert} fermer={() => setSoldeOuvert(false)} titre="Solde du compte commun">
        {soldeOuvert && lignes && (
          <FormulaireSolde calcule={vue.solde} lignes={lignes} releve={releve} fini={() => setSoldeOuvert(false)} />
        )}
      </Sheet>
    </>
  )
}

function Total({ montant, suffixe = 'par mois' }: { montant: number; suffixe?: string }) {
  return (
    <span className="block text-right leading-tight whitespace-nowrap">
      <span className="nombre block text-[0.98rem] font-extrabold">{euros(montant)}</span>
      {suffixe && <span className="block text-[0.78rem] font-semibold text-encre-2">{suffixe}</span>}
    </span>
  )
}

/** Le solde affiché par la banque : l'app repart de là. */
function FormulaireSolde({
  calcule,
  lignes,
  releve,
  fini,
}: {
  calcule: number | null
  lignes: LigneMensuelle[]
  releve: ReleveCompte | null
  fini: () => void
}) {
  const { moi } = useFoyer()
  const toast = useToast()
  const [texte, setTexte] = useState(calcule !== null ? String(calcule).replace('.', ',') : '')
  const valeur = lireSolde(texte)
  const liste = useMemo(() => aVerifier(lignes, releve, aujourdhui()), [lignes, releve])
  const [reponses, setReponses] = useState<Record<string, boolean>>({})
  const cle = (v: AVerifier) => `${v.ligne.id} ${v.prevu}`
  const passe = (v: AVerifier) => reponses[cle(v)] ?? v.passe
  const attendu = calcule !== null ? soldeAttendu(calcule, liste, passe) : null

  async function enregistrer(e: FormEvent) {
    e.preventDefault()
    if (valeur === null) return
    fini()
    const en_attente = liste.filter((v) => !passe(v)).map((v) => ({ ligne: v.ligne.id, le: v.prevu }))
    const { error } = await table('compte').insert({ solde: valeur, le: aujourdhui(), cree_par: moi.cle, en_attente })
    if (error) toast(`Solde non enregistré : ${error.message}`)
    else if (attendu !== null && Math.abs(valeur - attendu) >= 0.01)
      toast(`Solde mis à jour : ${signe(Math.round((valeur - attendu) * 100) / 100)} par rapport au calcul.`)
    else toast('Solde mis à jour.')
  }

  return (
    <form onSubmit={(e) => void enregistrer(e)}>
      <p className="mb-5 text-encre-2">
        Le montant affiché par la banque aujourd’hui, avec ce qui est déjà passé aujourd’hui. L’app repart de là, puis
        ajoute chaque versement et retire chaque prélèvement à sa date.
      </p>
      <label className="mb-2 block">
        <span className="mb-2 block text-[0.92rem] font-extrabold text-encre-2">Sur le compte aujourd’hui</span>
        <span className="flex items-baseline gap-2 rounded-[1.1rem] bg-zone-doux px-4 py-1.5 focus-within:shadow-[inset_0_0_0_2px_var(--zone-levre)]">
          <input
            className="chiffre w-full bg-transparent py-1 text-[2.7rem] outline-none placeholder:text-encre-3"
            inputMode="decimal"
            placeholder="0,00"
            value={texte}
            onChange={(e) => setTexte(e.target.value.replace(/[^\d.,\-−]/g, ''))}
            autoFocus
            required
          />
          <span className="chiffre text-[1.8rem] text-encre-2">€</span>
        </span>
      </label>
      {attendu !== null && (
        <p className="mb-5 text-[0.85rem] text-encre-3" aria-live="polite">D’après l’app : {montantSigne(attendu)}. Mettez le vrai montant s’il y a eu une dépense non notée.</p>
      )}
      {liste.length > 0 && (
        <fieldset className="mt-6">
          <legend className="text-[1.08rem] font-extrabold">Déjà passé à la banque ?</legend>
          <p className="mt-1 mb-2 text-[0.88rem] text-encre-2">
            Décochez ce que vous ne voyez pas encore sur le compte : l’app le comptera le prochain jour ouvré.
          </p>
          <ul>
            {liste.map((v) => (
              <li key={cle(v)}>
                <label className="flex min-h-11 cursor-pointer items-center gap-3 py-2">
                  <input
                    type="checkbox"
                    className="size-6 shrink-0 accent-[var(--zone-levre)]"
                    checked={passe(v)}
                    onChange={(e) => {
                      const coche = e.target.checked
                      setReponses((r) => ({ ...r, [cle(v)]: coche }))
                    }}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-bold">{v.ligne.titre}</span>
                    <span className="block text-[0.85rem] text-encre-2">
                      {passe(v) ? `Prévu ${jourEtMois(v.prevu)}` : `En attente, prévu ${jourEtMois(v.prevu)}`}
                    </span>
                  </span>
                  <span className={`nombre shrink-0 font-extrabold ${v.montant > 0 ? 'text-ok' : ''}`}>{signe(v.montant)}</span>
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
      )}
      <button type="submit" className="bouton bouton-principal mt-4 w-full" disabled={valeur === null}>
        Enregistrer le solde
      </button>
    </form>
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
    <div className="mt-4 flex h-3 gap-1" role="img" aria-label={description}>
      {verse >= depense ? (
        <>
          {depense > 0 && <span className="h-full rounded-full bg-current/85" style={{ width: `${(depense / max) * 100}%` }} />}
          {verse > depense && <span className="h-full flex-1 rounded-full bg-zone" />}
        </>
      ) : (
        <>
          {verse > 0 && <span className="h-full rounded-full bg-current/85" style={{ width: `${(verse / max) * 100}%` }} />}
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
  if (l.frequence === 'ponctuel') details.push(majuscule(jourAvecAnnee(l.debut)))
  else details.push(l.jour ? `${majuscule(leJour(l.jour))} du mois` : 'Jour à préciser')
  if (l.sens === 'revenu') details.push(prenom ? `Versé par ${prenom}` : 'Versé à deux')
  else details.push(prenom ? `Payé par ${prenom}` : 'Payé à deux')
  if (l.frequence === 'mensuel' && l.fin) {
    details.push(
      moisDe(l.fin) === moisCourant ? `Dernier mois : ${libelleMois(moisCourant)}` : `Arrêté après ${libelleMois(moisDe(l.fin))}`,
    )
  }
  return (
    <li>
      <button type="button" className="flex w-full items-center gap-3 px-4 py-3 text-left" onClick={ouvrir}>
        <span className="grid size-11 shrink-0 place-items-center rounded-[0.9rem] bg-zone-doux">
          {l.sens === 'revenu' ? (
            <Pastille cle={l.qui} taille={20} decoratif />
          ) : l.frequence === 'ponctuel' ? (
            <Receipt size={18} />
          ) : (
            <Repeat size={18} />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[1.02rem] font-bold">{l.titre}</span>
          {details.length > 0 && (
            <span className="mt-0.5 flex items-center gap-1.5 text-[0.85rem] text-encre-2">
              {l.sens === 'depense' && <Pastille cle={l.qui} taille={16} decoratif />}
              <span className="min-w-0">{details.join(' · ')}</span>
            </span>
          )}
        </span>
        <span className="nombre font-extrabold">{euros(Number(l.montant))}</span>
      </button>
    </li>
  )
}

function AjouterLigne({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <li>
      <button type="button" className="flex w-full items-center gap-3 px-4 py-3 text-left font-bold text-encre-2" onClick={onClick}>
        <span className="grid size-11 shrink-0 place-items-center rounded-[0.9rem] border-2 border-dashed border-levre">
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
  const [jour, setJour] = useState(ligne.jour ? String(ligne.jour) : '')

  const valeur = lireMontant(montant)
  const mensuel = frequence === 'mensuel'
  const depense = sens === 'depense'
  const debutChoisi = moisDebut && moisDebut <= moisCourant ? moisDebut : moisCourant
  // Déjà comptée des mois passés : on l'arrête au lieu de l'effacer, et un nouveau montant ne réécrit pas le passé
  const aUnPasse = existante && mensuel && Boolean(ligne.debut && (moisDe(ligne.debut) < moisCourant || ligne.suite_de))
  const finCeMois = Boolean(ligne.fin && moisDe(ligne.fin) === moisCourant)
  const garderLePasse = existante && mensuel && valeur !== null && valeur !== Number(ligne.montant) && debutChoisi < moisCourant
  const nomMoisCourant = libelleMois(moisCourant)
  const genre: 'abonnement' | 'supplementaire' | 'versement' = !depense ? 'versement' : mensuel ? 'abonnement' : 'supplementaire'

  function choisirGenre(g: typeof genre) {
    setSens(g === 'versement' ? 'revenu' : 'depense')
    setFrequence(g === 'supplementaire' ? 'ponctuel' : 'mensuel')
  }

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
      jour: mensuel && jour ? Number(jour) : null,
    }
    fini()
    if (!ligne.id) {
      const { error } = await table('mensuel').insert({ ...donnees, cree_par: moi.cle })
      if (error) toast(`Non enregistré : ${error.message}`)
      else
        toast(
          genre === 'supplementaire'
            ? `Dépense de ${euros(valeur)} ajoutée.`
            : `${genre === 'abonnement' ? 'Abonnement' : 'Versement'} de ${euros(valeur)} ajouté.`,
        )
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
          .update({
            titre: donnees.titre,
            qui: donnees.qui,
            jour: donnees.jour,
            debut: donnees.debut,
            fin: premierJour(decalerMois(moisCourant, -1)),
          })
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
            valeur={genre}
            changer={choisirGenre}
            options={[
              { valeur: 'abonnement', libelle: 'Abonnement ou charge' },
              { valeur: 'supplementaire', libelle: 'Dépense supplémentaire' },
              { valeur: 'versement', libelle: 'Argent versé sur le compte' },
            ]}
          />
        </Groupe>
      )}

      <label className="mb-5 block">
        <span className="mb-2 block text-[0.92rem] font-extrabold text-encre-2">
          {genre === 'abonnement'
            ? 'Montant par mois'
            : genre === 'supplementaire'
              ? 'Montant'
              : mensuel
                ? 'Montant versé chaque mois'
                : 'Montant versé'}
        </span>
        <span className="flex items-baseline gap-2 rounded-[1.1rem] bg-zone-doux px-4 py-1.5 focus-within:shadow-[inset_0_0_0_2px_var(--zone-levre)]">
          <input
            className="chiffre w-full bg-transparent py-1 text-[2.7rem] outline-none placeholder:text-encre-3"
            inputMode="decimal"
            placeholder="0,00"
            value={montant}
            onChange={(e) => setMontant(e.target.value.replace(/[^\d.,]/g, ''))}
            autoFocus={!existante}
            required
          />
          <span className="chiffre text-[1.8rem] text-encre-2">€</span>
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
          placeholder={
            genre === 'abonnement'
              ? 'Ex. Netflix, assurance habitation, électricité'
              : genre === 'supplementaire'
                ? 'Ex. Essence, pharmacie, cadeau'
                : 'Ex. Virement de Simon, salaire'
          }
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

      <Groupe etiquette={etiquetteQui(genre)}>
        <Choix
          etiquette={etiquetteQui(genre)}
          valeur={qui}
          changer={setQui}
          options={[
            { valeur: '', libelle: <><Pastille cle={null} taille={18} decoratif /> Nous deux</> },
            ...membres.map((m) => ({ valeur: m.cle, libelle: <><Pastille cle={m.cle} taille={18} decoratif /> {m.prenom}</> })),
          ]}
        />
      </Groupe>

      {mensuel && (
        <Champ
          etiquette={depense ? 'Prélevé chaque mois' : 'Versé chaque mois'}
          aide={Number(jour) >= 29 ? 'Les mois plus courts, compté le dernier jour du mois.' : undefined}
        >
          <select className="champ" value={jour} onChange={(e) => setJour(e.target.value)} required={!existante}>
            {!jour && (
              <option value="" disabled={!existante}>
                {existante ? 'Jour à préciser' : 'Choisir le jour'}
              </option>
            )}
            {Array.from({ length: 31 }, (_, i) => i + 1).map((j) => (
              <option key={j} value={String(j)}>
                {leJour(j)}
              </option>
            ))}
          </select>
        </Champ>
      )}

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
        <Champ etiquette={depense ? 'Date de la dépense' : 'Date du versement'}>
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
        <button
          type="submit"
          className="bouton bouton-principal flex-1"
          disabled={valeur === null || !titre.trim() || (mensuel && !existante && !jour)}
        >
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
      jour: ligne.jour,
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
      <p className="chiffre text-[2.4rem]">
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

function etiquetteQui(genre: 'abonnement' | 'supplementaire' | 'versement'): string {
  if (genre === 'abonnement') return 'Qui paie ?'
  if (genre === 'supplementaire') return 'Qui a payé ?'
  return 'Qui le verse ?'
}
