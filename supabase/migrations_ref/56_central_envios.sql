-- 56 · envios da cozinha central (FGLR) para as lojas: planilha "Requerimento Lojas" (Google Sheets), uma aba por loja e data,
-- coluna "Enviado" (caixas/pacotes) e "Recebido". Lido na sessão do usuário (só leitura) e gravado por central_envios_importar.
create table if not exists public.central_envios (
  loja_id text not null references public.lojas(id) on delete cascade,
  data date not null,
  aba text not null,
  secao text, produto text not null, embalagem text,
  enviado numeric, lote text, recebido text,
  atualizado_em timestamptz not null default now(),
  primary key (loja_id, aba, produto)
);
create index if not exists central_envios_ld on public.central_envios(loja_id, data);
alter table public.central_envios enable row level security;
drop policy if exists cenv_sel on public.central_envios;
create policy cenv_sel on public.central_envios for select to authenticated using (public.pode_ver(loja_id));

-- p = {abas:[{l, data:'AAAA-MM-DD', aba, itens:[[secao, produto, embalagem, enviado, lote, recebido], ...]}]}
create or replace function public.central_envios_importar(p jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare a jsonb; n int := 0; k int;
begin
  if auth.uid() is not null and not gestor() then raise exception 'sem permissão'; end if;
  for a in select * from jsonb_array_elements(coalesce(p->'abas','[]'::jsonb)) loop
    delete from central_envios where loja_id = a->>'l' and aba = a->>'aba';
    insert into central_envios(loja_id, data, aba, secao, produto, embalagem, enviado, lote, recebido)
    select distinct on (i->>1) a->>'l', (a->>'data')::date, a->>'aba', i->>0, i->>1, i->>2, nullif(i->>3,'')::numeric, i->>4, i->>5
    from jsonb_array_elements(a->'itens') i where coalesce(i->>1,'') <> ''
    on conflict (loja_id, aba, produto) do update set data = excluded.data, secao = excluded.secao, embalagem = excluded.embalagem, enviado = excluded.enviado, lote = excluded.lote, recebido = excluded.recebido, atualizado_em = now();
    get diagnostics k = row_count; n := n + k;
  end loop;
  insert into config(chave, valor) values ('central_envios', jsonb_build_object('atualizado_em', now()))
  on conflict (chave) do update set valor = config.valor || jsonb_build_object('atualizado_em', now());
  return jsonb_build_object('linhas', n);
end $$;
revoke all on function public.central_envios_importar(jsonb) from public, anon;
grant execute on function public.central_envios_importar(jsonb) to authenticated;
