import { CalendarPlus, Check, Clock, Leaf, Plus, RefreshCw, Trash2, X } from 'lucide-react'
import { type FormEvent, useMemo, useState } from 'react'
import { FicheMenu, MenuSemaine, type OuvrirMenu } from '../components/Menu'
import { Sheet } from '../components/Sheet'
import { useToast } from '../components/Toast'
import { Chargement, Erreur, Liste, Pastille, Section, TitrePage, Vide } from '../components/ui'
import { majuscule } from '../lib/dates'
import { useFoyer } from '../lib/foyer'
import { RAYONS, devinerRayon, normaliser, rayon, separerQuantite } from '../lib/rayons'
import { type Repas, ideesDeLaSemaine } from '../lib/repas'
import { table } from '../lib/supabase'
import type { Article, ArticleCatalogue } from '../lib/types'
import { useLive } from '../lib/useLive'

export function Courses() {
  const { moi, autre } = useFoyer()
  const toast = useToast()
  const [saisie, setSaisie] = useState('')
  const [confirmer, setConfirmer] = useState(false)
  const [page, setPage] = useState(0)
  const [menuChoix, setMenuChoix] = useState<Parameters<OuvrirMenu>[0] | null>(null)

  const { lignes: articles, setLignes, erreur, recharger } = useLive<Article>('courses', () =>
    table('courses').select('*').order('cree_le'),
  )
  const { lignes: catalogue } = useLive<ArticleCatalogue>('courses_catalogue', () =>
    table('courses_catalogue').select('*').order('nb_achats', { ascending: false }).limit(400),
  )

  // À prendre d'abord, puis ce qui est déjà dans le panier du drive
  const liste = useMemo(
    () => [...(articles ?? [])].sort((a, b) => Number(a.coche) - Number(b.coche) || a.cree_le.localeCompare(b.cree_le)),
    [articles],
  )
  const restants = liste.filter((a) => !a.coche).length
  // Ce qu'il reste à prendre, rangé par rayon dans l'ordre du magasin
  const parRayon = useMemo(() => {
    const aPrendre = liste.filter((a) => !a.coche)
    return RAYONS.map((r) => ({ rayon: r, articles: aPrendre.filter((a) => rayon(a.rayon).cle === r.cle) })).filter(
      (g) => g.articles.length > 0,
    )
  }, [liste])
  // Le panier, le dernier article pris en haut (pour le ressortir vite en cas d'erreur)
  const panier = useMemo(
    () => liste.filter((a) => a.coche).sort((a, b) => (b.coche_le ?? '').localeCompare(a.coche_le ?? '')),
    [liste],
  )
  const dejaSurLaListe = useMemo(() => new Set((articles ?? []).map((a) => normaliser(a.nom))), [articles])

  const recherche = normaliser(separerQuantite(saisie).nom)
  const suggestions = useMemo(() => {
    if (recherche.length < 2) return []
    return (catalogue ?? [])
      .filter((c) => normaliser(c.nom).includes(recherche) && !dejaSurLaListe.has(normaliser(c.nom)))
      .slice(0, 4)
  }, [catalogue, recherche, dejaSurLaListe])

  const idees = useMemo(() => ideesDeLaSemaine(page), [page])

  function erreurReseau(message: string) {
    toast(`Modification non enregistrée : ${message}`)
    void recharger()
  }

  /** Ajoute des articles (ceux déjà sur la liste sont ignorés). Renvoie le nombre ajouté. */
  async function ajouter(textes: string[]): Promise<number> {
    const nouveaux: Article[] = []
    const vus = new Set(dejaSurLaListe)
    for (const texte of textes) {
      const { nom: brut, quantite } = separerQuantite(texte)
      const nom = majuscule(brut.trim())
      const n = normaliser(nom)
      if (!nom || vus.has(n)) continue
      vus.add(n)
      const connu = catalogue?.find((c) => normaliser(c.nom) === n)
      nouveaux.push({
        id: crypto.randomUUID(),
        nom: connu?.nom ?? nom,
        quantite,
        rayon: connu?.rayon ?? devinerRayon(nom),
        coche: false,
        ajoute_par: moi.cle,
        cree_le: new Date().toISOString(),
        coche_le: null,
      })
    }
    if (nouveaux.length === 0) return 0
    setLignes((l) => [...(l ?? []), ...nouveaux])
    const { error } = await table('courses').insert(
      nouveaux.map(({ id, nom, quantite, rayon: r, ajoute_par }) => ({ id, nom, quantite, rayon: r, ajoute_par })),
    )
    if (error) erreurReseau(error.message)
    return nouveaux.length
  }

  async function soumettre(e: FormEvent) {
    e.preventDefault()
    const texte = saisie.trim()
    if (!texte) return
    setSaisie('')
    const n = await ajouter([texte])
    if (n === 0) toast(`${majuscule(separerQuantite(texte).nom)} est déjà sur la liste.`)
  }

  async function basculer(a: Article) {
    const coche = !a.coche
    const coche_le = coche ? new Date().toISOString() : null
    setLignes((l) => l?.map((x) => (x.id === a.id ? { ...x, coche, coche_le } : x)) ?? l)
    const { error } = await table('courses').update({ coche, coche_le }).eq('id', a.id)
    if (error) erreurReseau(error.message)
  }

  async function retirer(a: Article) {
    setLignes((l) => l?.filter((x) => x.id !== a.id) ?? l)
    const { error } = await table('courses').delete().eq('id', a.id)
    if (error) erreurReseau(error.message)
  }

  async function viderLaListe() {
    const tout = articles ?? []
    setConfirmer(false)
    setLignes([])
    const { error } = await table('courses')
      .delete()
      .in(
        'id',
        tout.map((a) => a.id),
      )
    if (error) return erreurReseau(error.message)
    toast('La liste est vide, prête pour le prochain drive.')
  }

  async function ajouterRepas(r: Repas) {
    const n = await ajouter(r.ingredients)
    toast(
      n === 0
        ? `Tout ce qu'il faut pour « ${r.nom} » est déjà sur la liste.`
        : `${n} ingrédient${n > 1 ? 's' : ''} pour « ${r.nom} » ajouté${n > 1 ? 's' : ''}.`,
    )
  }

  const pris = panier.length
  // Le bandeau dit l'essentiel : ce qu'il reste à prendre
  const sousTitre = !articles
    ? undefined
    : restants > 0
      ? `${restants} article${restants > 1 ? 's' : ''} à prendre`
      : pris > 0
        ? 'Tout est dans le panier'
        : "Ce qu'il ne faut pas oublier pour le prochain drive."

  return (
    <>
      <TitrePage sousTitre={sousTitre}>Courses</TitrePage>

      <div className="sticky top-0 z-20 -mt-2 bg-fond px-3 pt-[calc(env(safe-area-inset-top)+0.5rem)] pb-3">
        <form
          onSubmit={soumettre}
          className="carte flex gap-2 p-2 focus-within:shadow-[inset_0_0_0_2px_var(--zone-levre),0_4px_0_var(--levre)]"
        >
          <input
            className="min-w-0 flex-1 bg-transparent px-3 text-[1.05rem] font-semibold outline-none placeholder:font-medium placeholder:text-encre-3"
            placeholder="Lait, 2 baguettes, idée de repas…"
            value={saisie}
            onChange={(e) => setSaisie(e.target.value)}
            enterKeyHint="done"
            autoComplete="off"
            aria-label="Ajouter à la liste"
          />
          <button
            type="submit"
            className="grid size-12 shrink-0 place-items-center rounded-[0.95rem] bg-zone text-sur-zone shadow-[0_3px_0_var(--zone-levre)] transition-transform active:translate-y-0.5 disabled:bg-surface-2 disabled:text-encre-3 disabled:shadow-none"
            disabled={!saisie.trim()}
            aria-label="Ajouter à la liste"
          >
            <Plus size={26} strokeWidth={2.75} />
          </button>
        </form>
        {suggestions.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-2 px-1">
            {suggestions.map((s) => (
              <button
                key={s.nom_normalise}
                type="button"
                className="puce"
                onClick={() => {
                  const { quantite } = separerQuantite(saisie)
                  setSaisie('')
                  void ajouter([quantite ? `${quantite} ${s.nom}` : s.nom])
                }}
              >
                <Plus size={15} strokeWidth={2.75} className="text-zone-levre" /> {s.nom}
              </button>
            ))}
          </div>
        )}
      </div>

      {erreur && <Erreur message={erreur} />}
      {!articles && !erreur && <Chargement />}

      {articles && liste.length === 0 && (
        <Vide titre="La liste est vide.">
          Notez ici ce qu'il faut racheter ou une idée de repas : {autre.prenom} le verra tout de suite.
        </Vide>
      )}

      {liste.length > 0 && (
        <div>
          {parRayon.map(({ rayon: r, articles: duRayon }) => (
            <section key={r.cle} className="mt-6 first:mt-1">
              <h2 className="flex items-center gap-2.5 px-4 pb-2.5 text-[1.12rem]">
                <span className="grid size-9 shrink-0 place-items-center rounded-[0.9rem] bg-zone-doux text-encre" aria-hidden="true">
                  <r.icone size={19} strokeWidth={2.25} />
                </span>
                {r.nom}
                <span className="bulle">{duRayon.length}</span>
              </h2>
              <Liste>
                {duRayon.map((a) => (
                  <LigneArticle key={a.id} article={a} cocher={() => void basculer(a)} retirer={() => void retirer(a)} />
                ))}
              </Liste>
            </section>
          ))}

          {pris > 0 && (
            <Section titre="Dans le panier" compte={pris} repli={{ id: 'courses-panier', ouvert: false }}>
              <Liste>
                {panier.map((a) => (
                  <LigneArticle key={a.id} article={a} cocher={() => void basculer(a)} retirer={() => void retirer(a)} />
                ))}
              </Liste>
            </Section>
          )}

          <div className="mt-5 flex items-center gap-3 pr-3 pl-5">
            <span className="flex-1 text-[0.92rem] font-bold text-encre-2">
              {liste.length} article{liste.length > 1 ? 's' : ''}
              {pris > 0 && `, dont ${pris} déjà pris`}
            </span>
            <button
              type="button"
              onClick={() => setConfirmer(true)}
              className="bouton bouton-danger !px-3 !py-2 !text-[0.92rem]"
            >
              <Trash2 size={17} strokeWidth={2.5} /> Vider la liste
            </button>
          </div>
        </div>
      )}

      <MenuSemaine ouvrir={setMenuChoix} />

      <Section titre="Repas proposés" repli={{ id: 'courses-idees', ouvert: false }}>
        <div className="flex items-center gap-3 pr-3 pb-3 pl-5">
          <p className="flex-1 text-[0.92rem] text-encre-2">Pas d'idée ? Ajoutez les ingrédients d'un repas en un geste.</p>
          <button type="button" onClick={() => setPage((p) => p + 1)} className="bouton-pilule shrink-0">
            <RefreshCw size={15} strokeWidth={2.75} /> Autres idées
          </button>
        </div>
        <div className="flex snap-x snap-mandatory scroll-px-3 gap-3 overflow-x-auto px-3 pt-1 pb-3 [scrollbar-width:none]">
          {idees.map((r) => (
            <article key={r.nom} className="carte flex w-[17rem] shrink-0 snap-start flex-col p-4">
              <div className="flex items-start gap-3">
                <span className="grid size-14 shrink-0 place-items-center rounded-[0.9rem] bg-zone-doux text-[2rem]" aria-hidden="true">
                  {r.emoji}
                </span>
                <div className="min-w-0">
                  <h3 className="text-[1.15rem] leading-tight">{r.nom}</h3>
                  <p className="mt-1 flex flex-wrap items-center gap-x-2.5 text-[0.85rem] font-bold text-encre-2">
                    <span className="inline-flex items-center gap-1">
                      <Clock size={14} strokeWidth={2.5} /> {r.duree}
                    </span>
                    {r.vege && (
                      <span className="inline-flex items-center gap-1">
                        <Leaf size={14} strokeWidth={2.5} /> Végétarien
                      </span>
                    )}
                  </p>
                </div>
              </div>
              <ul className="mt-3 flex flex-1 flex-wrap content-start gap-1.5">
                {r.ingredients.map((i) => {
                  const surLaListe = dejaSurLaListe.has(normaliser(i))
                  return (
                    <li
                      key={i}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[0.85rem] font-bold ${
                        surLaListe ? 'bg-zone text-sur-zone' : 'bg-surface-2 text-encre-2'
                      }`}
                    >
                      {surLaListe && <Check size={13} strokeWidth={3.5} aria-hidden="true" />}
                      {i}
                      {surLaListe && <span className="sr-only">, déjà sur la liste</span>}
                    </li>
                  )
                })}
              </ul>
              <div className="mt-4 flex gap-2">
                <button type="button" className="bouton bouton-secondaire flex-1 !px-3 !py-2.5 !text-[0.92rem]" onClick={() => void ajouterRepas(r)}>
                  <Plus size={16} strokeWidth={2.75} /> Ingrédients
                </button>
                <button
                  type="button"
                  className="bouton bouton-principal flex-1 !px-3 !py-2.5 !text-[0.92rem]"
                  onClick={() => setMenuChoix({ repas: r })}
                >
                  <CalendarPlus size={16} strokeWidth={2.5} /> Au menu
                </button>
              </div>
            </article>
          ))}
        </div>
      </Section>

      <FicheMenu choix={menuChoix} fermer={() => setMenuChoix(null)} ajouterIngredients={(r) => void ajouterRepas(r)} />

      <Sheet ouvert={confirmer} fermer={() => setConfirmer(false)} titre="Vider la liste ?">
        <p className="text-encre-2">
          Les {liste.length} article{liste.length > 1 ? 's' : ''} de la liste seront supprimés, chez vous et chez {autre.prenom}.
        </p>
        <div className="mt-6 flex gap-3">
          <button type="button" className="bouton bouton-secondaire flex-1" onClick={() => setConfirmer(false)}>
            Annuler
          </button>
          <button
            type="button"
            className="bouton flex-1 bg-retard text-surface shadow-[0_4px_0_color-mix(in_srgb,var(--retard)_70%,black)] active:translate-y-0.5"
            onClick={() => void viderLaListe()}
          >
            Vider la liste
          </button>
        </div>
      </Sheet>
    </>
  )
}

/** Une ligne de la liste : la toucher met l'article dans le panier, ou l'en ressort */
function LigneArticle({ article: a, cocher, retirer }: { article: Article; cocher: () => void; retirer: () => void }) {
  return (
    <li className="flex items-center">
      <button
        type="button"
        onClick={cocher}
        aria-pressed={a.coche}
        className="flex min-h-15 min-w-0 flex-1 items-center gap-3 py-2 pl-4 text-left"
      >
        <span className={`case text-zone-levre ${a.coche ? '' : 'bg-zone-doux'}`} data-coche={a.coche} aria-hidden="true">
          {a.coche && <Check size={17} strokeWidth={3.5} />}
        </span>
        <span className={`min-w-0 flex-1 text-[1.05rem] leading-snug font-bold ${a.coche ? 'text-encre-2 line-through decoration-2' : ''}`}>
          {a.nom}
          {a.quantite && (
            <span className="nombre ml-2 inline-block rounded-full bg-surface-2 px-2 py-1 align-[0.08em] text-[0.85rem] leading-none font-extrabold text-encre-2">
              {a.quantite}
            </span>
          )}
        </span>
      </button>
      {!a.coche && <Pastille cle={a.ajoute_par} taille={20} />}
      <button
        type="button"
        onClick={retirer}
        className="grid size-12 shrink-0 place-items-center text-encre-3"
        aria-label={`Retirer ${a.nom}`}
      >
        <X size={19} strokeWidth={2.5} />
      </button>
    </li>
  )
}
