-- Mervans : solde du compte commun et jour de chaque mouvement (Budget → Mensuel)
--
-- `jour` : le jour du mois où un abonnement est prélevé ou un versement arrive (lignes « mensuel » ;
-- null = pas encore précisé, compté le 1er). Le 31 tombe le dernier jour des mois plus courts.
-- Les lignes « ponctuel » gardent leur date dans `debut` ; une dépense ponctuelle est une « dépense supplémentaire ».
--
-- `maison_compte` : les relevés du solde saisis à la main. Le dernier relevé fait foi : le solde affiché
-- est ce montant, plus les versements et moins les prélèvements datés après le jour du relevé.

alter table public.maison_mensuel
  add column jour smallint check (jour between 1 and 31);

create table public.maison_compte (
  id        uuid primary key default gen_random_uuid(),
  solde     numeric(12, 2) not null,
  le        date not null default current_date,
  cree_par  text references public.maison_membres(cle) on update cascade on delete set null,
  cree_le   timestamptz not null default now()
);
create index maison_compte_le_idx on public.maison_compte (le desc, cree_le desc);
create index maison_compte_cree_par_idx on public.maison_compte (cree_par);

revoke all on public.maison_compte from anon, authenticated;
grant select, insert, update, delete on public.maison_compte to authenticated;

alter table public.maison_compte enable row level security;
create policy "Foyer uniquement" on public.maison_compte
  for all to authenticated using ((select maison_prive.est_membre())) with check ((select maison_prive.est_membre()));

alter publication supabase_realtime add table public.maison_compte;
