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
      className="fixed inset-x-0 bottom-0 z-30 px-2.5"
      style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 0.5rem)' }}
      aria-label="Navigation principale"
    >
      <ul className="mx-auto flex h-[var(--hauteur-nav)] max-w-xl items-stretch gap-1 rounded-[1.6rem] bg-surface p-1.5 shadow-[0_4px_0_var(--levre),0_14px_30px_-18px_rgb(20_20_60/0.5)]">
        {ONGLETS.map(({ vers, libelle, icone: Icone, zone }) => {
          const n = compteurs[vers] ?? 0
          const alerte = vers !== '/courses'
          return (
            <li key={vers} className="flex-1" data-zone={zone}>
              <NavLink
                to={vers}
                end={vers === '/'}
                className={({ isActive }) =>
                  `flex h-full flex-col items-center justify-center gap-0.5 rounded-[1.15rem] text-[0.68rem] transition-transform active:translate-y-0.5 ${
                    isActive ? 'bg-zone font-extrabold text-sur-zone shadow-[0_3px_0_var(--zone-levre)]' : 'font-bold text-encre-3'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span className="relative">
                      <Icone size={23} strokeWidth={isActive ? 2.5 : 2} />
                      {n > 0 && (
                        <span
                          className={`absolute -top-2 -right-3 grid h-[1.2rem] min-w-[1.2rem] place-items-center rounded-full px-1 text-[0.66rem] leading-none font-extrabold ring-2 ring-surface ${
                            alerte ? 'bg-retard text-white' : 'bg-encre text-fond'
                          }`}
                        >
                          {n > 99 ? '99+' : n}
                        </span>
                      )}
                    </span>
                    {libelle}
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
