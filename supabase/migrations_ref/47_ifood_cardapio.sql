-- Saúde do cardápio do iFood: uma foto por loja e por dia (itens, pausados, sem foto, sem descrição, preço),
-- lida na tela Cardápio do Portal do Parceiro. O iFood não guarda histórico do cardápio: o histórico começa na 1ª leitura.
create table if not exists public.ifood_cardapio (
  loja_id text not null references public.lojas(id) on delete cascade,
  data date not null,
  resumo jsonb not null,
  itens jsonb not null default '[]'::jsonb,
  atualizado_em timestamptz not null default now(),
  primary key (loja_id, data)
);
alter table public.ifood_cardapio enable row level security;
drop policy if exists ic_sel on public.ifood_cardapio;
create policy ic_sel on public.ifood_cardapio for select to authenticated using (public.pode_ver(loja_id));

-- p = {data, lojas:{<loja_id>:{catalog:[resumo], menuItems:[...]}}}
create or replace function public.cardapio_importar(p jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare l text; dd jsonb; sid bigint; n int := 0; cat jsonb; ant jsonb;
begin
  if auth.uid() is not null and not public.gestor() then raise exception 'Somente gestores podem importar o cardápio'; end if;
  select id into sid from delivery_snap order by gerado_em desc nulls last, id desc limit 1;
  for l, dd in select key, value from jsonb_each(coalesce(p->'lojas','{}'::jsonb)) loop
    cat := dd->'catalog'->0;
    if cat is null then continue; end if;
    -- grupos de complementos não lidos: mantém o que havia
    if sid is not null and ((cat->'pausedAddonGroups') is null or jsonb_typeof(cat->'pausedAddonGroups')='null') then
      select dados->'catalog'->0->'pausedAddonGroups' into ant from delivery_snap_loja where snap_id=sid and loja_id=l;
      cat := cat || jsonb_build_object('pausedAddonGroups',coalesce(ant,'[]'::jsonb));
    end if;
    insert into ifood_cardapio(loja_id,data,resumo,itens,atualizado_em) values (l,(p->>'data')::date,cat,coalesce(dd->'menuItems','[]'::jsonb),now())
      on conflict (loja_id,data) do update set resumo=excluded.resumo, itens=excluded.itens, atualizado_em=now();
    if sid is not null then
      update delivery_snap_loja set dados = dados || jsonb_build_object('catalog',jsonb_build_array(cat),'menuItems',coalesce(dd->'menuItems','[]'::jsonb))
       where snap_id=sid and loja_id=l;
    end if;
    n := n+1;
  end loop;
  return jsonb_build_object('lojas',n,'data',p->>'data');
end $$;
revoke all on function public.cardapio_importar(jsonb) from public, anon;
grant execute on function public.cardapio_importar(jsonb) to authenticated;
