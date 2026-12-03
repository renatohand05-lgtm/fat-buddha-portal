-- 35 · Butantã em operação (abriu em 10/11/2026) e venda diária do relatório semanal no painel
-- Lojas sem nenhuma venda do caixa (vendas_hora_mes) passam a usar a venda por dia
-- do Colibri que vem da planilha semanal (rel_vendas_dia), para aparecerem no Painel operacional.

update public.lojas set status = 'operando' where id = 'butanta' and status = 'inauguracao';

create or replace function public.tg_rel_vendas_painel() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if new.fonte <> 'colibri' or new.faturamento is null then return null; end if;
  -- só para lojas sem o relatório do caixa (vendas por hora); quem tem caixa continua com ele
  if exists (select 1 from vendas_hora_mes v where v.loja_id = new.loja_id) then return null; end if;
  if not exists (select 1 from lojas l where l.id = new.loja_id) then return null; end if;
  insert into vendas_diarias(loja_id, data, salao, delivery, pedidos_salao, pedidos_delivery, origem)
  values (new.loja_id, new.data, 0, new.faturamento, 0, coalesce(new.pedidos,0)::int, 'relatorio_semanal')
  on conflict (loja_id, data) do update set delivery = excluded.delivery, pedidos_delivery = excluded.pedidos_delivery, demo = false
    where vendas_diarias.origem in ('relatorio_semanal') or vendas_diarias.demo;
  return null;
end $$;
drop trigger if exists trg_rel_vendas_painel on public.rel_vendas_dia;
create trigger trg_rel_vendas_painel after insert or update on public.rel_vendas_dia
  for each row execute function public.tg_rel_vendas_painel();

-- carga do que já foi importado (só lojas sem dados do caixa e dias sem venda lançada)
insert into public.vendas_diarias(loja_id, data, salao, delivery, pedidos_salao, pedidos_delivery, origem)
select r.loja_id, r.data, 0, r.faturamento, 0, coalesce(r.pedidos,0)::int, 'relatorio_semanal'
from public.rel_vendas_dia r
where r.fonte = 'colibri' and r.faturamento is not null
  and not exists (select 1 from public.vendas_hora_mes v where v.loja_id = r.loja_id)
  and not exists (select 1 from public.vendas_diarias d where d.loja_id = r.loja_id and d.data = r.data)
  and exists (select 1 from public.lojas l where l.id = r.loja_id)
  and r.data >= '2026-09-01';
