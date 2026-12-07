-- 52 · EverLoja (estoque e compras): compras por item, notas recebidas, perdas e saldo de estoque.
-- Lido das consultas do EverLoja na sessão do usuário (tools/everloja.js) e gravado por everloja_importar.
-- Preços de compra são dado comercial: item a item só a gestão vê; o resumo por loja segue pode_ver.

create table if not exists public.everloja_compras (
  id bigserial primary key,
  loja_id text not null references public.lojas(id) on delete cascade,
  mes text not null,                 -- AAAA-MM da consulta
  data date,                         -- data da nota (DANFEs Recebidas)
  nota text, serie text, fornecedor text,
  cd_item text, ds_item text, embalagem text, um text,
  qtd numeric, qt_emb numeric, qtd_base numeric,   -- qtd_base = qtd × qt_emb (na unidade do item)
  v_unit numeric, v_total numeric,
  familia text, grande_grupo text, grupo text, subgrupo text,
  atualizado_em timestamptz not null default now()
);
create index if not exists everloja_compras_lm on public.everloja_compras(loja_id, mes);
create index if not exists everloja_compras_item on public.everloja_compras(cd_item);
alter table public.everloja_compras enable row level security;
drop policy if exists elc_sel on public.everloja_compras;
create policy elc_sel on public.everloja_compras for select to authenticated using (public.gestor());

create table if not exists public.everloja_notas (
  loja_id text not null references public.lojas(id) on delete cascade,
  mes text not null,
  numero text not null, serie text not null default '', fornecedor text not null default '',
  razao text, data date, valor numeric,
  atualizado_em timestamptz not null default now(),
  primary key (loja_id, numero, serie, fornecedor)
);
alter table public.everloja_notas enable row level security;
drop policy if exists eln_sel on public.everloja_notas;
create policy eln_sel on public.everloja_notas for select to authenticated using (public.gestor());

create table if not exists public.everloja_perdas (
  loja_id text not null references public.lojas(id) on delete cascade,
  numero text not null,
  data date, movimento text, tipo text, obs text, deposito text,
  atualizado_em timestamptz not null default now(),
  primary key (loja_id, numero)
);
alter table public.everloja_perdas enable row level security;
drop policy if exists elp_sel on public.everloja_perdas;
create policy elp_sel on public.everloja_perdas for select to authenticated using (public.pode_ver(loja_id));

create table if not exists public.everloja_estoque (
  loja_id text not null references public.lojas(id) on delete cascade,
  data date not null,
  cd_item text not null, ds_item text, um text, qtd numeric, valor numeric,
  primary key (loja_id, data, cd_item)
);
alter table public.everloja_estoque enable row level security;
drop policy if exists ele_sel on public.everloja_estoque;
create policy ele_sel on public.everloja_estoque for select to authenticated using (public.gestor());

-- resumo por loja e mês (o que o portal mostra para todos que veem a loja)
create table if not exists public.everloja_resumo (
  loja_id text not null references public.lojas(id) on delete cascade,
  mes text not null,
  compras numeric, compras_cmv numeric, notas int, itens int, por_grupo jsonb,
  atualizado_em timestamptz not null default now(),
  primary key (loja_id, mes)
);
alter table public.everloja_resumo enable row level security;
drop policy if exists elr_sel on public.everloja_resumo;
create policy elr_sel on public.everloja_resumo for select to authenticated using (public.pode_ver(loja_id));

-- p = {blocos:[{l, mes, compras:[{cd_item,ds_item,embalagem,um,qtd,qt_emb,v_unit,v_total,fornecedor,nota,serie,familia,grande_grupo,grupo,subgrupo}],
--               notas:[{numero,serie,fornecedor,razao,data,valor}]}],
--      perdas:[{l,numero,data,movimento,tipo,obs,deposito}], estoque:[{l,data,cd_item,ds_item,um,qtd,valor}]}
create or replace function public.everloja_importar(p jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare b jsonb; n_c int := 0; n_n int := 0; n_p int := 0; n_e int := 0; k int;
begin
  if auth.uid() is not null and not gestor() then raise exception 'sem permissão'; end if;
  for b in select * from jsonb_array_elements(coalesce(p->'blocos','[]'::jsonb)) loop
    -- notas do mês: substitui as da loja/mês
    if b ? 'notas' then
      delete from everloja_notas where loja_id = b->>'l' and mes = b->>'mes';
      insert into everloja_notas(loja_id, mes, numero, serie, fornecedor, razao, data, valor)
      select distinct on (n->>'numero', coalesce(n->>'serie',''), coalesce(n->>'fornecedor',''))
             b->>'l', b->>'mes', n->>'numero', coalesce(n->>'serie',''), coalesce(n->>'fornecedor',''), n->>'razao', nullif(n->>'data','')::date, nullif(n->>'valor','')::numeric
      from jsonb_array_elements(b->'notas') n
      on conflict (loja_id, numero, serie, fornecedor) do update set mes = excluded.mes, razao = excluded.razao, data = excluded.data, valor = excluded.valor, atualizado_em = now();
      get diagnostics k = row_count; n_n := n_n + k;
    end if;
    if b ? 'compras' then
      delete from everloja_compras where loja_id = b->>'l' and mes = b->>'mes';
      insert into everloja_compras(loja_id, mes, data, nota, serie, fornecedor, cd_item, ds_item, embalagem, um, qtd, qt_emb, qtd_base, v_unit, v_total, familia, grande_grupo, grupo, subgrupo)
      select b->>'l', b->>'mes',
             (select nt.data from everloja_notas nt where nt.loja_id = b->>'l' and nt.numero = c->>'nota' and (nt.fornecedor = c->>'fornecedor' or true) order by (nt.fornecedor = c->>'fornecedor') desc limit 1),
             c->>'nota', c->>'serie', c->>'fornecedor', c->>'cd_item', c->>'ds_item', c->>'embalagem', c->>'um',
             nullif(c->>'qtd','')::numeric, nullif(c->>'qt_emb','')::numeric,
             nullif(c->>'qtd','')::numeric * coalesce(nullif(c->>'qt_emb','')::numeric, 1),
             nullif(c->>'v_unit','')::numeric, nullif(c->>'v_total','')::numeric,
             c->>'familia', c->>'grande_grupo', c->>'grupo', c->>'subgrupo'
      from jsonb_array_elements(b->'compras') c;
      get diagnostics k = row_count; n_c := n_c + k;
      insert into everloja_resumo(loja_id, mes, compras, compras_cmv, notas, itens, por_grupo)
      select b->>'l', b->>'mes', coalesce(sum(v_total),0),
             coalesce(sum(v_total) filter (where grande_grupo ~ '(INSUMOS|EMBALAGENS|BEBIDAS|ALIMENTOS)' and coalesce(grupo,'') !~ 'FUNCIONARIO'),0),
             count(distinct nota), count(*),
             (select coalesce(jsonb_object_agg(g, v), '{}'::jsonb) from (select coalesce(grande_grupo,'SEM GRUPO')||' · '||coalesce(grupo,'SEM GRUPO') g, round(sum(v_total),2) v from everloja_compras where loja_id = b->>'l' and mes = b->>'mes' group by 1) x)
      from everloja_compras where loja_id = b->>'l' and mes = b->>'mes'
      on conflict (loja_id, mes) do update set compras = excluded.compras, compras_cmv = excluded.compras_cmv, notas = excluded.notas, itens = excluded.itens, por_grupo = excluded.por_grupo, atualizado_em = now();
    end if;
  end loop;
  insert into everloja_perdas(loja_id, numero, data, movimento, tipo, obs, deposito)
  select distinct on (x->>'l', x->>'numero') x->>'l', x->>'numero', nullif(x->>'data','')::date, x->>'movimento', x->>'tipo', x->>'obs', x->>'deposito'
  from jsonb_array_elements(coalesce(p->'perdas','[]'::jsonb)) x where coalesce(x->>'numero','') <> ''
  on conflict (loja_id, numero) do update set data = excluded.data, movimento = excluded.movimento, tipo = excluded.tipo, obs = excluded.obs, deposito = excluded.deposito, atualizado_em = now();
  get diagnostics n_p = row_count;
  insert into everloja_estoque(loja_id, data, cd_item, ds_item, um, qtd, valor)
  select distinct on (x->>'l', x->>'data', x->>'cd_item') x->>'l', (x->>'data')::date, x->>'cd_item', x->>'ds_item', x->>'um', nullif(x->>'qtd','')::numeric, nullif(x->>'valor','')::numeric
  from jsonb_array_elements(coalesce(p->'estoque','[]'::jsonb)) x
  on conflict (loja_id, data, cd_item) do update set ds_item = excluded.ds_item, um = excluded.um, qtd = excluded.qtd, valor = excluded.valor;
  get diagnostics n_e = row_count;
  insert into config(chave, valor) values ('everloja', jsonb_build_object('atualizado_em', now()))
  on conflict (chave) do update set valor = config.valor || jsonb_build_object('atualizado_em', now());
  return jsonb_build_object('compras', n_c, 'notas', n_n, 'perdas', n_p, 'estoque', n_e);
end $$;
revoke all on function public.everloja_importar(jsonb) from public, anon;
grant execute on function public.everloja_importar(jsonb) to authenticated;

-- proteínas e preparos que chegam da cozinha central (FGLR), fora das compras da loja no EverLoja.
-- Lançado pela gestão por loja e mês (valor da transferência/nota da central) para fechar o CMV correto.
create table if not exists public.cmv_central (
  loja_id text not null references public.lojas(id) on delete cascade,
  mes text not null,
  valor numeric not null default 0,
  obs text,
  por uuid default auth.uid(),
  atualizado_em timestamptz not null default now(),
  primary key (loja_id, mes)
);
alter table public.cmv_central enable row level security;
drop policy if exists cmc_sel on public.cmv_central;
create policy cmc_sel on public.cmv_central for select to authenticated using (public.pode_ver(loja_id));
drop policy if exists cmc_ins on public.cmv_central;
create policy cmc_ins on public.cmv_central for insert to authenticated with check (public.gestor());
drop policy if exists cmc_upd on public.cmv_central;
create policy cmc_upd on public.cmv_central for update to authenticated using (public.gestor()) with check (public.gestor());
drop policy if exists cmc_del on public.cmv_central;
create policy cmc_del on public.cmv_central for delete to authenticated using (public.gestor());

-- contagens de estoque das lojas (planilhas ESTOQUE <LOJA> no Google Sheets: inventário do dia 1 e contagens semanais)
-- qtd na unidade base da contagem; cod/fator ligam o item ao insumo ou produção da Cozinha para valorizar pelo custo atual.
create table if not exists public.estoque_contagens (
  loja_id text not null references public.lojas(id) on delete cascade,
  data date not null,
  aba text, inventario boolean not null default false,
  secao text, item text not null, unidade text,
  qtd numeric, cod text, fator numeric,
  atualizado_em timestamptz not null default now(),
  primary key (loja_id, data, item)
);
alter table public.estoque_contagens enable row level security;
drop policy if exists ectg_sel on public.estoque_contagens;
create policy ectg_sel on public.estoque_contagens for select to authenticated using (public.gestor());
