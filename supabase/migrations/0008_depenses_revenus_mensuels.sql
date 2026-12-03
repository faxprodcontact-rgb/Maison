-- Mervans : dépenses et revenus mensuels (Budget → Mensuel)
-- Les abonnements et charges payés chaque mois, l'argent versé sur le compte (chaque mois ou une seule fois),
-- et le rab qui se cumule mois après mois.
--
-- Une ligne « mensuel » compte chaque mois de `debut` à `fin` (inclus ; null = toujours en cours).
-- Une ligne « ponctuel » compte seulement le mois de `debut` (la date du versement).
-- Quand le montant d'une ligne déjà comptée les mois passés change, l'app arrête l'ancienne le mois précédent
-- et crée la suite (`suite_de`) : les mois passés gardent l'ancien montant et le rab cumulé reste juste.
-- (Numéro 0008 : le 0007 est réservé à la synchro de l'agenda avec FaxProd.)

create table public.maison_mensuel (
  id         uuid primary key default gen_random_uuid(),
  sens       text not null check (sens in ('depense', 'revenu')),
  titre      text not null check (length(btrim(titre)) between 1 and 80),
  montant    numeric(10, 2) not null check (montant > 0),
  frequence  text not null default 'mensuel' check (frequence in ('mensuel', 'ponctuel')),
  qui        text references public.maison_membres(cle) on update cascade on delete set null,
  debut      date not null default current_date,
  fin        date,
  suite_de   uuid references public.maison_mensuel(id) on delete set null,
  cree_par   text references public.maison_membres(cle) on update cascade on delete set null,
  cree_le    timestamptz not null default now(),
  constraint maison_mensuel_fin_check check (fin is null or (frequence = 'mensuel' and fin >= debut))
);
create index maison_mensuel_qui_idx on public.maison_mensuel (qui);
create index maison_mensuel_suite_de_idx on public.maison_mensuel (suite_de);
create index maison_mensuel_cree_par_idx on public.maison_mensuel (cree_par);

revoke all on public.maison_mensuel from anon, authenticated;
grant select, insert, update, delete on public.maison_mensuel to authenticated;

alter table public.maison_mensuel enable row level security;
create policy "Foyer uniquement" on public.maison_mensuel
  for all to authenticated using ((select maison_prive.est_membre())) with check ((select maison_prive.est_membre()));

alter publication supabase_realtime add table public.maison_mensuel;
