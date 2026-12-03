import { useState } from 'react'
import { euros } from '../lib/categories'
import { useFoyer } from '../lib/foyer'
import { recommandation } from '../lib/mensuel'
import type { LigneMensuelle } from '../lib/types'
import { Pastille, Section } from './ui'

/** Pas du curseur de marge, en euros par mois. */
const PAS = 10

/**
 * Combien chacun devrait mettre sur le compte chaque mois, selon qui paie quoi,
 * avec un curseur de marge qui montre ce que ça met de côté en un an.
 */
export function CombienVerser({ lignes, mois }: { lignes: LigneMensuelle[]; mois: string }) {
  const { membres } = useFoyer()
  const [marge, setMarge] = useState(0)
  const reco = recommandation(
    lignes,
    mois,
    membres.map((m) => m.cle),
    marge,
  )
  // Jusqu'à la moitié des abonnements en marge, et au moins 100 € pour que le curseur serve à quelque chose
  const max = Math.max(100, Math.ceil((reco.totalCharges * 0.5) / 50) * 50)
  const reperes = [
    { libelle: 'Juste', valeur: 0 },
    { libelle: 'Un peu de marge', valeur: Math.round(max / 2 / PAS) * PAS },
    { libelle: 'Plus de marge', valeur: max },
  ]
  const verseAujourdhui = reco.parts.some((p) => p.actuel > 0)

  return (
    <Section titre="Combien verser ?" repli={{ id: 'mensuel-combien', ouvert: false }}>
      <div className="carte mx-3 p-4">
        <p className="text-[0.92rem] leading-snug text-encre-2">
          Chacun couvre ses abonnements et la moitié de ceux payés à deux.
        </p>

        <ul className="mt-4 grid gap-3.5">
          {reco.parts.map((p) => {
            const m = membres.find((x) => x.cle === p.cle)
            const ecart = p.recommande - p.actuel
            return (
              <li key={p.cle} className="flex items-center gap-3">
                <Pastille cle={p.cle} taille={32} decoratif />
                <span className="min-w-0 flex-1">
                  <span className="block font-extrabold">{m?.prenom}</span>
                  {verseAujourdhui && (
                    <span className="block text-[0.85rem] text-encre-2">
                      Aujourd’hui <span className="nombre">{euros(p.actuel)}</span>
                      {Math.abs(ecart) >= 1 && (
                        <span className={ecart > 0 ? 'text-retard' : 'text-ok'}>
                          {' '}
                          · {ecart > 0 ? `il manque ${euros(ecart, true)}` : `${euros(-ecart, true)} de plus que besoin`}
                        </span>
                      )}
                    </span>
                  )}
                </span>
                <span className="shrink-0 text-right">
                  <span className="chiffre block text-[1.7rem]">{euros(p.recommande, true)}</span>
                  <span className="text-[0.85rem] font-semibold text-encre-2">par mois</span>
                </span>
              </li>
            )
          })}
        </ul>

        <div className="mt-6">
          <div className="flex items-baseline justify-between gap-3">
            <label htmlFor="marge-mensuelle" className="font-extrabold">
              Marge
            </label>
            <span className="nombre text-[0.92rem] font-bold text-encre-2">
              {marge === 0 ? 'Juste assez' : `+${euros(marge, true)} par mois, ${euros(marge / Math.max(1, membres.length), true)} chacun`}
            </span>
          </div>
          <input
            id="marge-mensuelle"
            type="range"
            min={0}
            max={max}
            step={PAS}
            value={Math.min(marge, max)}
            onChange={(e) => setMarge(Number(e.target.value))}
            aria-valuetext={marge === 0 ? 'Juste assez, sans marge' : `${marge} euros de marge par mois`}
            className="curseur mt-2 h-8 w-full cursor-pointer"
          />
          <div className="flex justify-between gap-2 text-[0.82rem]">
            {reperes.map((r) => (
              <button
                key={r.libelle}
                type="button"
                onClick={() => setMarge(r.valeur)}
                aria-pressed={marge === r.valeur}
                className={`rounded-full px-2.5 py-1 font-bold ${marge === r.valeur ? 'bg-zone-doux text-encre' : 'text-encre-3'}`}
              >
                {r.libelle}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 flex items-center gap-3 rounded-[1.1rem] bg-zone-doux px-4 py-3">
          <span className="flex-1 leading-snug">
            <span className="block font-extrabold">Mis de côté en un an</span>
            <span className="block text-[0.85rem] text-encre-2">
              <span className="nombre">{euros(reco.totalRecommande, true)}</span> versés pour{' '}
              <span className="nombre">{euros(reco.totalCharges)}</span> d’abonnements chaque mois
            </span>
          </span>
          <span className="chiffre shrink-0 text-[1.6rem] text-ok">+{euros(reco.resteParAn, true)}</span>
        </div>
        <p className="mt-2 text-[0.85rem] text-encre-3">Montants arrondis à l’euro supérieur.</p>
      </div>
    </Section>
  )
}
