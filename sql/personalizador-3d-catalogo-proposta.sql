-- Proposta local. Não altera catalog_filaments existente.
begin;
create view public.cz_3d_catalog_filaments as
select c.id,c.brand,c.material,c.color_name,c.color_reference,c.available
from public.catalog_filaments c
join public.filaments f on f.id=c.id
where f.is_archived is false;
revoke all on public.cz_3d_catalog_filaments from public,anon,authenticated;
grant select on public.cz_3d_catalog_filaments to anon,authenticated,service_role;
commit;
-- Vista deliberadamente expõe apenas colunas públicas e exclui arquivados.
-- Testar grants, RLS das tabelas base, exposição REST e ausência de dados privados.
