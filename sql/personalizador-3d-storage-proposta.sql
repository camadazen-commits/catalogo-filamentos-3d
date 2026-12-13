-- PROPOSTA LOCAL, após personalizador-3d-proposta.sql.
-- Criar bucket PRIVADO cz-3d-geometry pela API/dashboard Storage no ambiente de teste.
-- Limite inicial proposto 10 MiB, application/json; MIME não prova conteúdo.
begin;
alter table public.cz_3d_publications add constraint cz_3d_geometry_revision_path
 check (geometry_key = print_id::text || '/' || revision::text || '.json');
-- Clientes não escrevem objetos: serviço de publicação futuro valida conteúdo e usa upload sem upsert.
-- Admin pode consultar geometria; visitante só descarrega revisão ativa de artigo público.
create policy cz_3d_geometry_admin_read on storage.objects for select to authenticated
 using (bucket_id='cz-3d-geometry' and (select public.is_catalog_admin()));
create policy cz_3d_geometry_public_read on storage.objects for select to anon,authenticated
 using (bucket_id='cz-3d-geometry'
 and storage.allow_any_operation(array['object.get_authenticated_info','object.get_authenticated'])
 and exists(select 1 from public.cz_3d_publications p
 where p.geometry_key=storage.objects.name and p.active
 and exists(select 1 from public.catalog_prints c where c.id=p.print_id)));
-- Sem INSERT/UPDATE/DELETE para clientes. Verificar todas as políticas permissivas existentes.
-- Não emitir URLs assinados ao visitante; usar download autenticado com chave publishable.
commit;
-- Testar disponibilidade e semântica de allow_any_operation na versão Storage instalada.
-- Testar acesso direto, listagem, assinatura, upload, overwrite, remoção, ocultação e desativação.
-- Nunca manipular diretamente linhas storage.objects para apagar ficheiros.
