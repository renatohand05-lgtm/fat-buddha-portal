-- 54 · contagens lançadas no EverLoja (Lançamentos › Contagem), lidas na sessão do usuário (só leitura) e usadas
-- para ajustar as contagens das planilhas (estoque_contagens): onde o EverLoja tem o item na mesma data
-- (ou no dia anterior, ex.: 31/10 para o inventário de 01/11), vale a quantidade lançada no EverLoja.
create table if not exists public.everloja_contagens (
  loja_id text not null references public.lojas(id) on delete cascade,
  nr text not null, data date not null, nome text,
  cd_item text not null, ds_item text, um text, qtd numeric,
  atualizado_em timestamptz not null default now(),
  primary key (loja_id, nr, cd_item)
);
alter table public.everloja_contagens enable row level security;
drop policy if exists elct_sel on public.everloja_contagens;
create policy elct_sel on public.everloja_contagens for select to authenticated using (public.gestor());

create or replace function public.contagens_ajustar(l text default null) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare n int;
begin
  if auth.uid() is not null and not gestor() then raise exception 'sem permissão'; end if;
  with ev as (
    select loja_id, data, cd_item, sum(qtd) qtd from everloja_contagens where l is null or loja_id = l group by 1,2,3
  ), alvo as (
    select e.loja_id, e.data, e.item, e.fator, coalesce(e.qtd_planilha, e.qtd) qp,
           coalesce((select v.qtd from ev v where v.loja_id=e.loja_id and v.cd_item=e.cod and v.data=e.data),
                    (select v.qtd from ev v where v.loja_id=e.loja_id and v.cd_item=e.cod and v.data=e.data-1)) qe
    from estoque_contagens e where e.cod is not null and (l is null or e.loja_id = l)
  )
  update estoque_contagens e set
    qtd_planilha = coalesce(e.qtd_planilha, e.qtd),
    qtd_everloja = a.qe,
    qtd = case when a.qe is null then a.qp else round(a.qe / nullif(coalesce(a.fator,1),0), 4) end,
    ajuste = case when a.qe is null then null
                  when abs(a.qe - a.qp*coalesce(a.fator,1)) <= greatest(0.01, 0.02*abs(a.qe)) then 'igual ao EverLoja'
                  else 'ajustado pelo EverLoja' end
  from alvo a where e.loja_id=a.loja_id and e.data=a.data and e.item=a.item;
  get diagnostics n = row_count;
  return jsonb_build_object('linhas', n);
end $$;
revoke all on function public.contagens_ajustar(text) from public, anon;
grant execute on function public.contagens_ajustar(text) to authenticated;

-- p = {contagens:[{l, nr, data:'AAAA-MM-DD', nome, itens:[[cd_item, ds_item, um, qtd], ...]}]}
create or replace function public.everloja_contagens_importar(p jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare n int;
begin
  if auth.uid() is not null and not gestor() then raise exception 'sem permissão'; end if;
  insert into everloja_contagens(loja_id, nr, data, nome, cd_item, ds_item, um, qtd)
  select distinct on (c->>'l', c->>'nr', i->>0) c->>'l', c->>'nr', (c->>'data')::date, c->>'nome', i->>0, i->>1, i->>2, nullif(i->>3,'')::numeric
  from jsonb_array_elements(coalesce(p->'contagens','[]'::jsonb)) c, jsonb_array_elements(c->'itens') i
  where coalesce(i->>0,'') <> ''
  on conflict (loja_id, nr, cd_item) do update set data = excluded.data, nome = excluded.nome, ds_item = excluded.ds_item, um = excluded.um, qtd = excluded.qtd, atualizado_em = now();
  get diagnostics n = row_count;
  return jsonb_build_object('contagens', n) || contagens_ajustar(null);
end $$;
revoke all on function public.everloja_contagens_importar(jsonb) from public, anon;
grant execute on function public.everloja_contagens_importar(jsonb) to authenticated;
