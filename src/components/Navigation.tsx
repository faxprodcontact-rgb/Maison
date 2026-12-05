import { useFoyer } from '../lib/foyer'
import { NavLink } from 'react-router-dom'
import { aujourdhui } from '../lib/dates'
import { table } from '../lib/supabase'
import { useLive } from '../lib/useLive'
import { ONGLETS } from '../lib/zones'

export function Navigation() {
  const { moi } = useFoyer()
  // Pastilles sur les onglets : articles à acheter, tâches du jour, entretien en retard
  const { lignes: courses } = useLive<{ id: string }>('courses', () =>
    table('courses').select('id').eq('coche', false),
  )
  const { lignes: taches } = useLive<{ id: string }>('taches', () =>
    table('taches').select('id').is('fait_le', null).lte('echeance', aujourdhui()),
  )
  const { lignes: entretien } = useLive<{ id: string }>('entretien', () =>
    table('entretien').select('id').lte('prochaine', aujourdhui()),
  )
  // Questions qui attendent ma réponse, ou mes questions refusées
  const { lignes: questions } = useLive<{ id: string }>('evenements', () =>
    table('evenements')
      .select('id')
      .or(`and(statut.eq.question,question_a.eq.${moi.cle}),and(statut.eq.refuse,cree_par.eq.${moi.cle})`),
  )

  const compteurs: Record<string, number> = {
    '/courses': courses?.length ?? 0,
    '/taches': taches?.length ?? 0,
    '/entretien': entretien?.length ?? 0,
    '/agenda': questions?.length ?? 0,
  }

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-30 px-3"
      style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 0.75rem)' }}
      aria-label="Navigation principale"
    >
      <ul className="mx-auto flex h-[var(--hauteur-nav)] max-w-xl items-stretch gap-0.5 rounded-full bg-vedette p-1.5 shadow-[0_12px_30px_-14px_rgb(16_22_58/0.6)]">
        {ONGLETS.map(({ vers, libelle, icone: Icone }) => {
          const n = compteurs[vers] ?? 0
          const alerte = vers !== '/courses'
          return (
            <li key={vers} className="flex min-w-11 flex-1 justify-center has-[[aria-current=page]]:flex-[2.4]">
              <NavLink
                to={vers}
                end={vers === '/'}
                aria-label={libelle}
                className={({ isActive }) =>
                  `flex h-full w-full items-center justify-center gap-1.5 rounded-full text-[0.82rem] font-semibold transition-colors active:scale-95 ${
                    isActive ? 'bg-accent text-sur-zone' : 'text-[var(--vedette-texte-2)]'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span className="relative">
                      <Icone size={21} strokeWidth={isActive ? 2.4 : 2} aria-hidden="true" />
                      {n > 0 && !isActive && (
                        <span
                          className={`absolute -top-2 -right-2.5 grid h-[1.15rem] min-w-[1.15rem] place-items-center rounded-full px-1 text-[0.64rem] leading-none font-bold ring-2 ring-[var(--vedette)] ${
                            alerte ? 'bg-retard text-white' : 'bg-surface text-encre'
                          }`}
                        >
                          {n > 99 ? '99+' : n}
                        </span>
                      )}
                    </span>
                    {isActive && <span aria-hidden="true">{libelle}</span>}
                  </>
                )}
              </NavLink>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
