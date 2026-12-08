-- Leitura mais rápida: as funções de permissão (SECURITY DEFINER) eram executadas linha a linha.
-- Com (select ...) o Postgres calcula uma vez por consulta. A regra de quem vê o quê não muda.
-- (aplicada em 08/12/2026: CMV de ~9 s para ~1,2 s; carga inicial de ~2,3 s para ~0,7 s)
do $$
declare r record; novo text;
begin
  for r in select tablename, policyname, qual from pg_policies where schemaname='public' and cmd='SELECT' loop
    novo := case r.qual
      when 'pode_ver(loja_id)' then '((select public.ve_tudo()) or public.pode_ver(loja_id))'
      when 'gestor()' then '(select public.gestor())'
      when '(meu_papel() IS NOT NULL)' then '((select public.meu_papel()) is not null)'
      when 've_tudo()' then '(select public.ve_tudo())'
      when '(ve_tudo() OR (COALESCE((meu_papel() <> ''colaborador''::text), false) AND pode_ver(loja_id)))'
        then '((select public.ve_tudo()) or (coalesce(((select public.meu_papel()) <> ''colaborador''), false) and public.pode_ver(loja_id)))'
      when '(ve_tudo() OR ((loja_id IS NOT NULL) AND COALESCE((meu_papel() <> ''colaborador''::text), false) AND pode_ver(loja_id)))'
        then '((select public.ve_tudo()) or ((loja_id is not null) and coalesce(((select public.meu_papel()) <> ''colaborador''), false) and public.pode_ver(loja_id)))'
      when 'COALESCE((meu_papel() <> ''colaborador''::text), false)' then 'coalesce(((select public.meu_papel()) <> ''colaborador''), false)'
      else null end;
    if novo is not null then
      execute format('alter policy %I on public.%I using (%s)', r.policyname, r.tablename, novo);
    end if;
  end loop;
end $$;
