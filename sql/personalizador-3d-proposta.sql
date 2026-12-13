-- PROPOSTA PARA TESTE LOCAL. Não executar em produção.
-- Não inclui Storage, publicação validada nem endpoint de pedidos.
begin;
create table public.cz_3d_drafts (
 print_id bigint primary key references public.prints(id) on delete cascade,
 mode text not null default 'off' check (mode in ('off','view','custom')),
 config jsonb not null default '{}'::jsonb check (jsonb_typeof(config)='object'),
 updated_at timestamptz not null default now()
);
create table public.cz_3d_publications (
 print_id bigint not null references public.prints(id) on delete cascade,
 revision uuid not null default gen_random_uuid(),
 mode text not null check (mode in ('view','custom')),
 active boolean not null default false,
 public_config jsonb not null check (jsonb_typeof(public_config)='object'),
 geometry_key text not null check (length(geometry_key) between 1 and 512),
 primary key(print_id,revision)
);
create unique index cz_3d_one_active on public.cz_3d_publications(print_id) where active;
alter table public.cz_3d_drafts enable row level security;
alter table public.cz_3d_publications enable row level security;
revoke all on public.cz_3d_drafts,public.cz_3d_publications from public,anon,authenticated;
grant select,insert,update,delete on public.cz_3d_drafts to authenticated;
grant select on public.cz_3d_publications to anon,authenticated;
create policy cz_3d_admin_drafts on public.cz_3d_drafts for all to authenticated
 using ((select public.is_catalog_admin())) with check ((select public.is_catalog_admin()));
create policy cz_3d_admin_read_publications on public.cz_3d_publications for select to authenticated
 using ((select public.is_catalog_admin()));
-- A vista existente catalog_prints é a fronteira pública; verificar grants e definição no ambiente local.
create policy cz_3d_public_read on public.cz_3d_publications for select to anon,authenticated
 using (active and exists(select 1 from public.catalog_prints p where p.id=cz_3d_publications.print_id));
-- Escrita de publicações deliberadamente não concedida a clientes, incluindo admin.
-- Futuro serviço de publicação deverá validar autorização e conteúdo antes de escrita atómica.
commit;
