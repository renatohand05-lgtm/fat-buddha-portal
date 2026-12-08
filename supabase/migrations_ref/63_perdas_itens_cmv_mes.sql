-- 63: itens das perdas do EverLoja e CMV do mês por loja (alimenta o Painel operacional)
create table if not exists public.everloja_perdas_itens (
  loja_id text not null references public.lojas(id) on delete cascade,
  numero text not null, linha int not null,
  codigo text, descricao text, qtd numeric,
  primary key (loja_id, numero, linha)
);
alter table public.everloja_perdas_itens enable row level security;
drop policy if exists epi_sel on public.everloja_perdas_itens;
create policy epi_sel on public.everloja_perdas_itens for select to authenticated using ((select public.pode_ver(loja_id)));

create or replace function public.everloja_perdas_itens_importar(p jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $function$
declare d jsonb; n int := 0; k int;
begin
  if auth.uid() is not null and not gestor() then raise exception 'sem permissão'; end if;
  for d in select * from jsonb_array_elements(coalesce(p->'docs','[]'::jsonb)) loop
    insert into everloja_perdas(loja_id, numero, data, movimento, tipo, obs, deposito)
    values (d->>'l', d->>'numero', (d->>'data')::date, d->>'movimento', d->>'tipo', d->>'obs', d->>'deposito')
    on conflict (loja_id, numero) do update set data=excluded.data, movimento=excluded.movimento, tipo=excluded.tipo, obs=excluded.obs, deposito=excluded.deposito, atualizado_em=now();
    delete from everloja_perdas_itens where loja_id=d->>'l' and numero=d->>'numero';
    insert into everloja_perdas_itens(loja_id, numero, linha, codigo, descricao, qtd)
    select d->>'l', d->>'numero', (o-1)::int, nullif(substring(i->>0 from '^\s*([0-9]+)\s*-'),''), regexp_replace(i->>0,'^\s*[0-9]+\s*-\s*',''), nullif(i->>1,'')::numeric
    from jsonb_array_elements(d->'itens') with ordinality as t(i,o);
    get diagnostics k = row_count; n := n + k;
  end loop;
  return jsonb_build_object('itens', n);
end $function$;

create table if not exists public.cmv_mes (
  loja_id text not null references public.lojas(id) on delete cascade,
  mes text not null,
  cmv numeric, cmv_planilha numeric, cmv_teorico numeric,
  vendas numeric, compras numeric, central numeric,
  estoque_inicial numeric, estoque_final numeric,
  data_ini date, data_fim date, parcial boolean,
  atualizado_em timestamptz not null default now(),
  primary key (loja_id, mes)
);
alter table public.cmv_mes enable row level security;
-- leitura por quem vê a loja; gravação pela gestão (o portal recalcula ao abrir o CMV)
