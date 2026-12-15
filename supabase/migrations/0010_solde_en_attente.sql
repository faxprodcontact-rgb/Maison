-- Mervans : prélèvements pas encore passés au moment où le solde est saisi (Budget → Mensuel)
--
-- `en_attente` : les mouvements prévus avant le relevé mais que la banque n'a pas encore passés (week-end, jour férié),
-- sous la forme [{"ligne": "<id de maison_mensuel>", "le": "AAAA-MM-JJ"}]. L'app les compte le jour ouvré suivant.
-- Les anciens relevés gardent une liste vide : leur calcul ne change pas.

alter table public.maison_compte
  add column en_attente jsonb not null default '[]'::jsonb
  constraint maison_compte_en_attente_check check (jsonb_typeof(en_attente) = 'array');
