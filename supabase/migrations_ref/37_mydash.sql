-- 37 · MyDash (Colibri) como base de vendas do portal
-- Fonte: conector MyDash (BI sobre o PDV Colibri). A carga é feita pela tarefa diária
-- (05h55) e por cargas manuais, sempre via mydash_importar(p jsonb).
-- Formato de p (todas as chaves opcionais; loja = id do portal: brooklyn, perdizes, tatuape, vilamariana):
--   dia : [{l,d,f,p, c:{canal:[valor,pedidos]}, t:{turno:valor}, g:{categoria:valor}, x:[cancel_ped,cancel_valor]}]
--   hora: [{l,d,h:[[hora,valor],...]}]
--   mes : [{l,m,f,p, c:{canal:valor}, g:{categoria:valor}, t:{turno:valor}}]
--   prod: [{l,per:'AAAA-MM' ou 'AAAA-MM-DD', i:[[produto,categoria,qtd,valor,classe],...]}]
--   caixa:[{l,d, ...campos livres}]
--   backfill_ate: 'AAAA-MM-DD'  (dia mais antigo já detalhado pela carga retroativa)

create table if not exists mydash_dia (
  loja_id text not null references lojas(id), data date not null,
  faturamento numeric, pedidos int, canais jsonb, turnos jsonb, categorias jsonb,
  cancel_pedidos int, cancel_valor numeric, detalhado boolean not null default false,
  atualizado_em timestamptz not null default now(), primary key (loja_id, data));
create table if not exists mydash_hora (
  loja_id text not null references lojas(id), data date not null, hora smallint not null check (hora between 0 and 23),
  valor numeric not null default 0, primary key (loja_id, data, hora));
create table if not exists mydash_mes (
  loja_id text not null references lojas(id), mes text not null check (mes ~ '^\d{4}-\d{2}$'),
  faturamento numeric, pedidos int, canais jsonb, categorias jsonb, turnos jsonb,
  atualizado_em timestamptz not null default now(), primary key (loja_id, mes));
create table if not exists mydash_produtos (
  loja_id text not null references lojas(id), periodo text not null check (periodo ~ '^\d{4}-\d{2}(-\d{2})?$'),
  produto text not null, categoria text, qtd numeric, valor numeric, classe text,
  primary key (loja_id, periodo, produto));
create table if not exists mydash_caixas (
  loja_id text not null references lojas(id), data date not null, dados jsonb not null,
  primary key (loja_id, data));

do $$ declare t text; begin
  foreach t in array array['mydash_dia','mydash_hora','mydash_mes','mydash_produtos','mydash_caixas'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists sel on %I', t);
    execute format('create policy sel on %I for select using (pode_ver(loja_id))', t);
  end loop; end $$;

insert into config(chave, valor) values ('mydash', jsonb_build_object(
  'lojas', jsonb_build_object(
    '3167122a-687b-4133-95f8-f78332a7b14d','brooklyn',
    '3f356789-f58d-4fe6-90da-c30395ef5e6f','perdizes',
    'd4f3f42b-58d1-453e-aefd-063f050f1240','tatuape',
    '349d72da-7ae6-4f42-a89c-9209c3c63499','vilamariana'),
  'inicio','2026-04-27'))
on conflict (chave) do update set valor = config.valor || excluded.valor;

-- canal de delivery?
create or replace function mydash_delivery(c text) returns boolean language sql immutable as $$
  select c ~* '(ifood|99|delivery|rappi|keeta|aiqfome|app|entrega|uber)' $$;

-- reflete mydash_dia / mydash_hora nas tabelas que o painel usa
create or replace function mydash_sincronizar(p_de date, p_ate date) returns int
language plpgsql security definer set search_path to 'public' as $$
declare n int := 0;
begin
  perform set_config('fb.tr','1',true);
  with base as (
    select d.loja_id, d.data, d.faturamento f, coalesce(d.pedidos,0) p, d.canais, d.detalhado,
           m.canais mc
      from mydash_dia d left join mydash_mes m on m.loja_id = d.loja_id and m.mes = to_char(d.data,'YYYY-MM')
     where d.data between p_de and p_ate and coalesce(d.faturamento,0) > 0),
  calc as (
    select b.*,
      case when b.canais is not null and b.canais <> '{}'::jsonb then
        (select coalesce(sum((v->>0)::numeric) filter (where not mydash_delivery(k)),0) from jsonb_each(b.canais) e(k,v)) end sal_v,
      case when b.canais is not null and b.canais <> '{}'::jsonb then
        (select coalesce(sum((v->>1)::numeric) filter (where not mydash_delivery(k)),0) from jsonb_each(b.canais) e(k,v)) end sal_p,
      (select case when sum((v#>>'{}')::numeric) > 0 then
         sum((v#>>'{}')::numeric) filter (where not mydash_delivery(k)) / sum((v#>>'{}')::numeric) end
         from jsonb_each(b.mc) e(k,v)) share_mes
    from base b),
  fin as (
    select loja_id, data,
      round(coalesce(sal_v, f * coalesce(share_mes,0)),2) salao,
      coalesce(sal_p, round(p * coalesce(share_mes,0)))::int ps,
      f, p, (sal_v is not null) exato
    from calc)
  insert into vendas_diarias(loja_id, data, salao, delivery, pedidos_salao, pedidos_delivery, origem, demo)
  select loja_id, data, least(salao,f), greatest(f - salao,0), least(ps,p), greatest(p - ps,0),
         case when exato then 'mydash' else 'mydash_est' end, false
    from fin
  on conflict (loja_id, data) do update set salao = excluded.salao, delivery = excluded.delivery,
     pedidos_salao = excluded.pedidos_salao, pedidos_delivery = excluded.pedidos_delivery,
     origem = excluded.origem, demo = false
   where vendas_diarias.origem is null or vendas_diarias.demo
      or vendas_diarias.origem in ('mydash','mydash_est','relatorio_semanal','importacao');
  get diagnostics n = row_count;

  -- hora a hora: divide salão/delivery pela proporção do dia
  delete from vendas_hora v using (select distinct loja_id, data from mydash_hora where data between p_de and p_ate) h
   where v.loja_id = h.loja_id and v.data = h.data and (v.origem in ('mydash') or v.demo);
  insert into vendas_hora(loja_id, data, hora, salao, delivery, origem, demo)
  select h.loja_id, h.data, h.hora,
         round(h.valor * coalesce(vd.salao / nullif(vd.salao + vd.delivery,0),0),2),
         round(h.valor * (1 - coalesce(vd.salao / nullif(vd.salao + vd.delivery,0),0)),2), 'mydash', false
    from mydash_hora h left join vendas_diarias vd on vd.loja_id = h.loja_id and vd.data = h.data
   where h.data between p_de and p_ate and h.valor > 0
  on conflict (loja_id, data, hora) do nothing;

  -- itens do dia (controle diário / CMV)
  insert into vendas_itens(loja_id, data, item, quantidade, valor, origem, demo)
  select loja_id, periodo::date, produto, qtd, valor, 'mydash', false
    from mydash_produtos
   where length(periodo) = 10 and periodo::date between p_de and p_ate and coalesce(qtd,0) > 0
  on conflict (loja_id, data, item) do update set quantidade = excluded.quantidade, valor = excluded.valor, origem = 'mydash', demo = false;
  return n;
end $$;

create or replace function mydash_importar(p jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare r jsonb; mp jsonb; l text; dmin date; dmax date; n_dia int := 0; n_hora int := 0; n_mes int := 0; n_prod int := 0; n_cx int := 0; n_vd int;
begin
  if auth.uid() is not null and not gestor() then raise exception 'sem permissão'; end if;
  select valor->'lojas' into mp from config where chave = 'mydash';

  for r in select * from jsonb_array_elements(coalesce(p->'dia','[]')) loop
    l := coalesce(mp->>(r->>'l'), r->>'l');
    insert into mydash_dia as t(loja_id, data, faturamento, pedidos, canais, turnos, categorias, cancel_pedidos, cancel_valor, detalhado)
    values (l, (r->>'d')::date, (r->>'f')::numeric, (r->>'p')::int, r->'c', r->'t', r->'g',
            (r->'x'->>0)::int, (r->'x'->>1)::numeric, r ? 'c')
    on conflict (loja_id, data) do update set
      faturamento = coalesce(excluded.faturamento, t.faturamento), pedidos = coalesce(excluded.pedidos, t.pedidos),
      canais = coalesce(excluded.canais, t.canais), turnos = coalesce(excluded.turnos, t.turnos),
      categorias = coalesce(excluded.categorias, t.categorias),
      cancel_pedidos = coalesce(excluded.cancel_pedidos, t.cancel_pedidos), cancel_valor = coalesce(excluded.cancel_valor, t.cancel_valor),
      detalhado = t.detalhado or excluded.detalhado, atualizado_em = now();
    dmin := least(dmin, (r->>'d')::date); dmax := greatest(dmax, (r->>'d')::date); n_dia := n_dia + 1;
  end loop;

  for r in select * from jsonb_array_elements(coalesce(p->'hora','[]')) loop
    l := coalesce(mp->>(r->>'l'), r->>'l');
    delete from mydash_hora where loja_id = l and data = (r->>'d')::date;
    insert into mydash_hora(loja_id, data, hora, valor)
    select l, (r->>'d')::date, (x->>0)::int, (x->>1)::numeric from jsonb_array_elements(r->'h') x;
    dmin := least(dmin, (r->>'d')::date); dmax := greatest(dmax, (r->>'d')::date); n_hora := n_hora + 1;
  end loop;

  for r in select * from jsonb_array_elements(coalesce(p->'mes','[]')) loop
    l := coalesce(mp->>(r->>'l'), r->>'l');
    insert into mydash_mes as t(loja_id, mes, faturamento, pedidos, canais, categorias, turnos)
    values (l, r->>'m', (r->>'f')::numeric, (r->>'p')::int, r->'c', r->'g', r->'t')
    on conflict (loja_id, mes) do update set faturamento = coalesce(excluded.faturamento, t.faturamento),
      pedidos = coalesce(excluded.pedidos, t.pedidos), canais = coalesce(excluded.canais, t.canais),
      categorias = coalesce(excluded.categorias, t.categorias), turnos = coalesce(excluded.turnos, t.turnos), atualizado_em = now();
    n_mes := n_mes + 1;
  end loop;

  for r in select * from jsonb_array_elements(coalesce(p->'prod','[]')) loop
    l := coalesce(mp->>(r->>'l'), r->>'l');
    delete from mydash_produtos where loja_id = l and periodo = r->>'per';
    insert into mydash_produtos(loja_id, periodo, produto, categoria, qtd, valor, classe)
    select l, r->>'per', x->>0, x->>1, (x->>2)::numeric, (x->>3)::numeric, x->>4 from jsonb_array_elements(r->'i') x
    on conflict do nothing;
    if length(r->>'per') = 10 then dmin := least(dmin, (r->>'per')::date); dmax := greatest(dmax, (r->>'per')::date); end if;
    n_prod := n_prod + 1;
  end loop;

  for r in select * from jsonb_array_elements(coalesce(p->'caixa','[]')) loop
    l := coalesce(mp->>(r->>'l'), r->>'l');
    insert into mydash_caixas(loja_id, data, dados) values (l, (r->>'d')::date, r - 'l' - 'd')
    on conflict (loja_id, data) do update set dados = excluded.dados;
    n_cx := n_cx + 1;
  end loop;

  -- mês mudou? re-sincroniza o mês inteiro (proporção salão/delivery estimada depende dele)
  if n_mes > 0 then
    select least(dmin, min(to_date(x->>'m','YYYY-MM'))), greatest(dmax, max((to_date(x->>'m','YYYY-MM') + interval '1 month - 1 day')::date))
      into dmin, dmax from jsonb_array_elements(p->'mes') x;
  end if;
  n_vd := case when dmin is not null then mydash_sincronizar(dmin, dmax) else 0 end;

  update config set valor = valor || jsonb_build_object('ultima_importacao', now())
     || case when p ? 'backfill_ate' then jsonb_build_object('backfill_ate', p->>'backfill_ate') else '{}'::jsonb end
   where chave = 'mydash';
  return jsonb_build_object('dias', n_dia, 'horas', n_hora, 'meses', n_mes, 'produtos', n_prod, 'caixas', n_cx,
                            'vendas_diarias', n_vd, 'de', dmin, 'ate', dmax);
end $$;

revoke all on function mydash_importar(jsonb) from public, anon;
revoke all on function mydash_sincronizar(date, date) from public, anon, authenticated;
grant execute on function mydash_importar(jsonb) to authenticated;

-- o que falta do histórico (usado pela tarefa diária para a carga retroativa)
create or replace function mydash_pendentes(n int default 28) returns jsonb
language sql stable security definer set search_path to 'public' as $$
  with mp as (select key uuid, value #>> '{}' loja from config, jsonb_each(valor->'lojas') where chave='mydash')
  select jsonb_build_object(
    'lojas', (select jsonb_object_agg(loja, uuid) from mp),
    'hora', (select coalesce(jsonb_agg(jsonb_build_object('l',loja_id,'d',data,'uuid',(select uuid from mp where mp.loja=x.loja_id)) order by data desc, loja_id),'[]') from (
        select d.loja_id, d.data from mydash_dia d
         where d.faturamento > 0 and d.data < current_date
           and not exists (select 1 from mydash_hora h where h.loja_id=d.loja_id and h.data=d.data)
         order by d.data desc, d.loja_id limit n) x),
    'canal', (select coalesce(jsonb_agg(jsonb_build_object('l',loja_id,'d',data,'uuid',(select uuid from mp where mp.loja=x.loja_id)) order by data desc),'[]') from (
        select d.loja_id, d.data from mydash_dia d join mydash_mes m on m.loja_id=d.loja_id and m.mes=to_char(d.data,'YYYY-MM')
         where d.faturamento > 0 and d.canais is null and d.data < current_date
           and exists (select 1 from jsonb_object_keys(m.canais) k where not mydash_delivery(k))
         order by d.data desc limit n) x),
    'prod_meses', (select coalesce(jsonb_agg(jsonb_build_object('l',loja_id,'m',mes,'uuid',(select uuid from mp where mp.loja=x.loja_id)) order by mes desc),'[]') from (
        select m.loja_id, m.mes from mydash_mes m
         where m.mes < to_char(current_date,'YYYY-MM')
           and not exists (select 1 from mydash_produtos p where p.loja_id=m.loja_id and p.periodo=m.mes)
         order by m.mes desc, m.loja_id limit 4) x));
$$;
revoke all on function mydash_pendentes(int) from public, anon;
