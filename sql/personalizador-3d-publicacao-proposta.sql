-- PROPOSTA LOCAL. Depende das duas propostas anteriores.
-- Não é um endpoint de publicação completo. Apenas backend de confiança,
-- após autenticar administrador e validar geometria/configuração/catálogo.
begin;
create function public.cz_3d_activate_revision(
 p_print_id bigint, p_revision uuid, p_expected_revision uuid
) returns void language plpgsql security invoker set search_path = '' as $$
declare v_current uuid; v_key text;
begin
 if p_print_id is null or p_revision is null then raise exception 'Identificadores obrigatórios'; end if;
 -- Serializa publicação e desativação por artigo, incluindo primeira publicação.
 perform 1 from public.prints where id=p_print_id for update;
 if not found then raise exception 'Artigo inexistente'; end if;
 select revision into v_current from public.cz_3d_publications where print_id=p_print_id and active;
 if v_current is distinct from p_expected_revision then raise exception 'Revisão ativa alterada'; end if;
 select geometry_key into v_key from public.cz_3d_publications
 where print_id=p_print_id and revision=p_revision and not active;
 if not found then raise exception 'Revisão candidata inexistente ou ativa'; end if;
 if not exists(select 1 from storage.objects where bucket_id='cz-3d-geometry' and name=v_key)
 then raise exception 'Geometria inexistente'; end if;
 update public.cz_3d_publications set active=false where print_id=p_print_id and active;
 update public.cz_3d_publications set active=true where print_id=p_print_id and revision=p_revision;
 if not found then raise exception 'Falha de ativação'; end if;
end;
$$;
create function public.cz_3d_deactivate(p_print_id bigint,p_expected_revision uuid)
 returns void language plpgsql security invoker set search_path='' as $$
declare v_current uuid;
begin
 perform 1 from public.prints where id=p_print_id for update;
 if not found then raise exception 'Artigo inexistente'; end if;
 select revision into v_current from public.cz_3d_publications where print_id=p_print_id and active;
 if v_current is distinct from p_expected_revision then raise exception 'Revisão ativa alterada'; end if;
 update public.cz_3d_publications set active=false where print_id=p_print_id and active;
end;
$$;
revoke all on function public.cz_3d_activate_revision(bigint,uuid,uuid),public.cz_3d_deactivate(bigint,uuid) from public,anon,authenticated;
grant execute on function public.cz_3d_activate_revision(bigint,uuid,uuid),public.cz_3d_deactivate(bigint,uuid) to service_role;
grant select,insert,update on public.cz_3d_publications to service_role;
commit;
-- Verificar grants efetivos service_role em prints e storage.objects.
-- A presença de metadados Storage não prova integridade do objeto.
-- Backend deve verificar upload, conteúdo, hash, limites, catálogo e autorização.
-- Limpeza de órfãos deve coordenar-se com publicação; nunca apagar candidato em curso.
-- Testar concorrência, rollback, revisão obsoleta, acesso anon/authenticated e desativação.
