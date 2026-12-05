-- Campanhas (Desempenho › Marketing) e Financeiro do iFood, lidos na tela do Portal do Parceiro.
-- Histórico: campanhas por período (últimos 30 dias de cada leitura + meses fechados) e financeiro mês a mês.
create table if not exists public.ifood_campanhas (
  loja_id text not null references public.lojas(id) on delete cascade,
  periodo text not null,            -- 'd30' (janela móvel) ou 'YYYY-MM' (mês fechado)
  fim date not null,                -- último dia do período
  inicio date,
  resumo jsonb not null,            -- pedidos com promoção, vendas, investimento loja/iFood, retorno, ticket
  lista jsonb not null default '[]'::jsonb, -- campanhas: name, orders, gmv, invest, roi
  atualizado_em timestamptz not null default now(),
  primary key (loja_id, periodo, fim)
);
alter table public.ifood_campanhas enable row level security;
drop policy if exists icp_sel on public.ifood_campanhas;
create policy icp_sel on public.ifood_campanhas for select to authenticated using (public.pode_ver(loja_id));

create table if not exists public.ifood_financeiro_mes (
  loja_id text not null references public.lojas(id) on delete cascade,
  mes text not null,                -- 'YYYY-MM'
  dados jsonb not null,             -- sales, fees, servicesPromos, adjustments, net, transferred, pending, directToStore, refunds, repasses[]
  atualizado_em timestamptz not null default now(),
  primary key (loja_id, mes)
);
alter table public.ifood_financeiro_mes enable row level security;
drop policy if exists ifm_sel on public.ifood_financeiro_mes;
create policy ifm_sel on public.ifood_financeiro_mes for select to authenticated using (public.pode_ver(loja_id));

-- p = {lojas:{<loja_id>:{campanhas:{d30|YYYY-MM:{inicio,fim,...,list:[...]}}, financeiro:{YYYY-MM:{...}}}}}
create or replace function public.financeiro_importar(p jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare l text; dd jsonb; k text; v jsonb; sid bigint; nc int := 0; nf int := 0; mesAtual text; fm text; fin jsonb; d30 jsonb;
begin
  if auth.uid() is not null and not public.gestor() then raise exception 'Somente gestores podem importar campanhas e financeiro'; end if;
  mesAtual := to_char((now() at time zone 'America/Sao_Paulo')::date,'YYYY-MM');
  select id into sid from delivery_snap order by gerado_em desc nulls last, id desc limit 1;
  for l, dd in select key, value from jsonb_each(coalesce(p->'lojas','{}'::jsonb)) loop
    if not exists (select 1 from lojas where id=l) then continue; end if;
    for k, v in select key, value from jsonb_each(coalesce(dd->'campanhas','{}'::jsonb)) loop
      if (v->>'fim') is null then continue; end if;
      insert into ifood_campanhas(loja_id,periodo,fim,inicio,resumo,lista,atualizado_em)
        values (l,k,(v->>'fim')::date,(v->>'inicio')::date,v-'list',coalesce(v->'list','[]'::jsonb),now())
        on conflict (loja_id,periodo,fim) do update set inicio=excluded.inicio, resumo=excluded.resumo, lista=excluded.lista, atualizado_em=now();
      nc := nc+1;
    end loop;
    for k, v in select key, value from jsonb_each(coalesce(dd->'financeiro','{}'::jsonb)) loop
      if k !~ '^\d{4}-\d{2}$' or (v->>'sales') is null then continue; end if;
      insert into ifood_financeiro_mes(loja_id,mes,dados,atualizado_em) values (l,k,v,now())
        on conflict (loja_id,mes) do update set dados=excluded.dados, atualizado_em=now();
      nf := nf+1;
    end loop;
    if sid is not null then
      d30 := null; fin := null; fm := null;
      -- snapshot: campanhas dos últimos 30 dias (leitura mais recente) e financeiro do último mês fechado
      select resumo || jsonb_build_object('list',lista) into d30 from ifood_campanhas where loja_id=l and periodo='d30' order by fim desc, atualizado_em desc limit 1;
      select mes, dados into fm, fin from ifood_financeiro_mes where loja_id=l and mes<mesAtual order by mes desc limit 1;
      update delivery_snap_loja set dados = dados
          || case when d30 is not null then jsonb_build_object('campaignsStore', d30-'list', 'campaignsList', coalesce(d30->'list','[]'::jsonb)) else '{}'::jsonb end
          || case when fin is not null then jsonb_build_object('finance', fin || jsonb_build_object('mes',fm)) else '{}'::jsonb end
        where snap_id=sid and loja_id=l;
    end if;
  end loop;
  if sid is not null then
    select max(mes) into fm from ifood_financeiro_mes where mes<mesAtual;
    if fm is not null then update delivery_snap set rede = coalesce(rede,'{}'::jsonb) || jsonb_build_object('financeMonth',fm) where id=sid; end if;
  end if;
  return jsonb_build_object('campanhas',nc,'meses_financeiro',nf);
end $$;
revoke all on function public.financeiro_importar(jsonb) from public, anon;
grant execute on function public.financeiro_importar(jsonb) to authenticated;
