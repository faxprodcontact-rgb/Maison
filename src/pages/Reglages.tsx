import { ChevronLeft, Settings } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ReglagesNotifications } from '../components/Notifications'
import { Pastille, Section, TitrePage } from '../components/ui'
import { useFoyer } from '../lib/foyer'
import { supabase } from '../lib/supabase'

export function Reglages() {
  const { moi, email } = useFoyer()

  return (
    <>
      <TitrePage
        icone={Settings}
        avant={
          <Link
            to="/"
            className="inline-flex items-center gap-1 rounded-full bg-surface/45 py-1.5 pr-3.5 pl-2 text-[0.92rem] font-bold active:translate-y-0.5"
          >
            <ChevronLeft size={19} strokeWidth={2.75} /> Accueil
          </Link>
        }
      >
        Réglages
      </TitrePage>

      <div className="carte mx-3 flex items-center gap-4 px-4 py-4">
        <Pastille cle={moi.cle} taille={48} decoratif />
        <div className="min-w-0 flex-1">
          <p className="font-titre text-[1.35rem] leading-tight font-bold">{moi.prenom}</p>
          <p className="truncate font-semibold text-encre-2">{email}</p>
        </div>
      </div>

      <ReglagesNotifications />

      <Section titre="Installer l'app sur votre téléphone" repli={{ id: 'reglages-installer', ouvert: false }}>
        <div className="carte mx-3 px-4 py-4">
          <h3 className="text-[1.1rem]">Sur iPhone</h3>
          <p className="mt-1 text-encre-2">
            Ouvrez l'app dans Safari, touchez le bouton Partager (le carré avec une flèche), puis « Sur l'écran
            d'accueil ».
          </p>
          <h3 className="mt-4 text-[1.1rem]">Sur Android</h3>
          <p className="mt-1 text-encre-2">Ouvrez l'app dans Chrome, touchez le menu ⋮, puis « Installer l'application ».</p>
        </div>
      </Section>

      <div className="mx-3 mt-7">
        <button type="button" className="bouton bouton-secondaire w-full" onClick={() => void supabase.auth.signOut()}>
          Se déconnecter
        </button>
      </div>
    </>
  )
}
