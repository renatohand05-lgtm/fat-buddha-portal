-- 44 · Colibri Cloud (PDV) lido direto pelas consultas do Colibri Cloud
-- Fonte: consultas do Colibri Cloud (grupofatbuddha.colibricloud.com), lidas pela sessão
-- do Chrome do usuário e enviadas ao portal pela tela de importação (sessão de gestor).
-- O MyDash continua sendo a base de vendas (traz o canal iFood × delivery próprio);
-- o Colibri completa: meios de pagamento, fechamento de caixa por turno, descontos,
-- entregadores, atendentes, taxa de serviço, pessoas, venda por hora de cada dia e
-- serve de reserva quando o MyDash não trouxe o dia. A rotina roda de hora em hora: o dia de hoje
-- (parcial) fica só em colibri_dado e no acumulado por hora; venda diária e itens recebem só dias fechados.
--
-- p = { de:'AAAA-MM-DD', ate:'AAAA-MM-DD', itens:[{l:loja_id, d:'AAAA-MM-DD', r:rel, x:jsonb}] }
-- rel: dia  x=[fat_total, servico, fat_real, pessoas]
--      hora x=[[hora, valor, servico, real, pessoas],...]
--      pag  x=[[meio, valor, servico],...]
--      modo x=[[modo, faturamento, pessoas, servico, atendimentos],...]
--      prod x=[[grupo, codigo, produto, qtd, valor],...]
--      atend x=[[atendente, qtd, valor],...]
--      turno x=[[turno_id, funcionario, meio, venda, sangria, suprimento, calculado, informado, diferenca, abertura, fechamento],...]
--      desc x=[[modo, motivo, descricao, funcionario, qtd, valor],...]
--      entrega x=[[entregador, qtd, taxa, total],...]
--      cancel x=[[...campos],...]
--      canal_hora x=[[hora, balcao, ifood, 99food, delivery_proprio, atend_balcao, atend_entrega],...]  (só nas cargas de até 10 dias)

create table if not exists colibri_dado (
  loja_id text not null,
  data date not null,
  rel text not null,
  x jsonb not null,
  atualizado_em timestamptz not null default now(),
  primary key (loja_id, data, rel)
);
alter table colibri_dado enable row level security;
drop policy if exists colibri_dado_ler on colibri_dado;
create policy colibri_dado_ler on colibri_dado for select using (pode_ver(loja_id));
create index if not exists colibri_dado_rel_data on colibri_dado(rel, data);

create or replace function colibri_importar(p jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare r jsonb; n int := 0; dmin date; dmax date; n_vd int := 0; n_hm int := 0; n_it int := 0;
begin
  if auth.uid() is not null and not gestor() then raise exception 'sem permissão'; end if;
  for r in select * from jsonb_array_elements(coalesce(p->'itens','[]')) loop
    insert into colibri_dado(loja_id, data, rel, x) values (r->>'l', (r->>'d')::date, r->>'r', r->'x')
    on conflict (loja_id, data, rel) do update set x = excluded.x, atualizado_em = now();
    n := n + 1;
    dmin := least(coalesce(dmin, (r->>'d')::date), (r->>'d')::date);
    dmax := greatest(coalesce(dmax, (r->>'d')::date), (r->>'d')::date);
  end loop;
  if n = 0 then return jsonb_build_object('itens', 0); end if;

  -- venda diária: o Colibri entra quando o MyDash não trouxe o dia ou só estimou salão × delivery
  with m as (
    select c.loja_id, c.data,
      sum(case when e->>0 ilike 'entrega%' or e->>0 ilike 'delivery%' then 0 else (e->>1)::numeric end) sal,
      sum(case when e->>0 ilike 'entrega%' or e->>0 ilike 'delivery%' then (e->>1)::numeric else 0 end) del,
      sum(case when e->>0 ilike 'entrega%' or e->>0 ilike 'delivery%' then 0 else coalesce((e->>4)::int,0) end) psal,
      sum(case when e->>0 ilike 'entrega%' or e->>0 ilike 'delivery%' then coalesce((e->>4)::int,0) else 0 end) pdel
    from colibri_dado c, jsonb_array_elements(c.x) e
    where c.rel = 'modo' and c.data between dmin and dmax and c.data < (now() at time zone 'America/Sao_Paulo')::date group by 1,2),
  d as (select c.loja_id, c.data, (c.x->>2)::numeric real from colibri_dado c where c.rel='dia' and c.data between dmin and dmax)
  insert into vendas_diarias(loja_id, data, salao, delivery, pedidos_salao, pedidos_delivery, origem, demo)
  select m.loja_id, m.data,
         round(case when coalesce(m.sal+m.del,0)>0 and d.real is not null then d.real*m.sal/(m.sal+m.del) else m.sal end,2),
         round(case when coalesce(m.sal+m.del,0)>0 and d.real is not null then d.real*m.del/(m.sal+m.del) else m.del end,2),
         m.psal, m.pdel, 'colibri', false
    from m left join d using (loja_id, data)
  on conflict (loja_id, data) do update set salao = excluded.salao, delivery = excluded.delivery,
     pedidos_salao = excluded.pedidos_salao, pedidos_delivery = excluded.pedidos_delivery, origem = 'colibri', demo = false
   where vendas_diarias.origem is null or vendas_diarias.demo
      or vendas_diarias.origem in ('colibri','mydash_est','relatorio_semanal','importacao');
  get diagnostics n_vd = row_count;

  -- faturamento por hora acumulado do mês (base "Vendas do caixa (Colibri)")
  with h as (
    select c.loja_id, to_char(c.data,'YYYY-MM') mes, (e->>0)::int hora,
           sum((e->>1)::numeric) valor, sum((e->>2)::numeric) servico, sum((e->>3)::numeric) real, sum((e->>4)::int) pessoas,
           max(c.data) ate
      from colibri_dado c, jsonb_array_elements(c.x) e
     where c.rel = 'hora' and to_char(c.data,'YYYY-MM') in (select distinct to_char(g::date,'YYYY-MM') from generate_series(dmin, dmax, interval '1 day') g)
     group by 1,2,3),
  mx as (select loja_id, mes, max(ate) ate from h group by 1,2)
  insert into vendas_hora_mes(loja_id, mes, hora, valor, servico, total_real, pessoas, ate, fonte)
  select h.loja_id, h.mes, h.hora, h.valor, h.servico, h.real, h.pessoas, mx.ate, 'Colibri'
    from h join mx using (loja_id, mes)
   where h.valor > 0 or h.pessoas > 0
  on conflict (loja_id, mes, hora) do update set valor = excluded.valor, servico = excluded.servico,
     total_real = excluded.total_real, pessoas = excluded.pessoas, ate = excluded.ate, fonte = 'Colibri';
  get diagnostics n_hm = row_count;

  -- itens vendidos: só completa dias que o MyDash não trouxe
  insert into vendas_itens(loja_id, data, item, quantidade, valor, origem, demo)
  select c.loja_id, c.data, e->>2, sum((e->>3)::numeric), sum((e->>4)::numeric), 'colibri', false
    from colibri_dado c, jsonb_array_elements(c.x) e
   where c.rel = 'prod' and c.data between dmin and dmax and c.data < (now() at time zone 'America/Sao_Paulo')::date and coalesce((e->>3)::numeric,0) > 0
     and not exists (select 1 from vendas_itens v where v.loja_id = c.loja_id and v.data = c.data and v.origem = 'mydash')
   group by 1,2,3
  on conflict (loja_id, data, item) do update set quantidade = excluded.quantidade, valor = excluded.valor
   where vendas_itens.origem in ('colibri') or vendas_itens.demo;
  get diagnostics n_it = row_count;

  insert into config(chave, valor) values ('colibri', jsonb_build_object('atualizado_em', now(), 'de', dmin, 'ate', dmax))
  on conflict (chave) do update set valor = coalesce(config.valor,'{}'::jsonb) || jsonb_build_object('atualizado_em', now(),
     'ate', greatest(dmax, coalesce((config.valor->>'ate')::date, dmax)),
     'de', least(dmin, coalesce((config.valor->>'de')::date, dmin)));

  return jsonb_build_object('itens', n, 'de', dmin, 'ate', dmax, 'vendas_diarias', n_vd, 'hora_mes', n_hm, 'itens_vendidos', n_it);
end $$;
revoke all on function colibri_importar(jsonb) from public, anon;
grant execute on function colibri_importar(jsonb) to authenticated;
