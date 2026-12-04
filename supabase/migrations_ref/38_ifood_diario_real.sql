-- 38 · iFood por dia com dados reais
-- 1) relatório semanal (aba "apps flash" = números do próprio iFood) → ifood_diario, origem 'relatorio_semanal'
-- 2) onde o relatório ainda não chegou, o canal iFood do MyDash (mydash_dia.canais) → origem 'mydash'
-- Linhas de demonstração são substituídas; lançamentos manuais e da API não são tocados.
create or replace function tg_rel_ifood_diario() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if new.fonte <> 'ifood' or new.faturamento is null then return null; end if;
  if not exists (select 1 from lojas l where l.id = new.loja_id) then return null; end if;
  perform set_config('fb.tr','1',true);
  insert into ifood_diario(loja_id, data, faturamento, pedidos, origem, demo)
  values (new.loja_id, new.data, new.faturamento, new.pedidos::int, 'relatorio_semanal', false)
  on conflict (loja_id, data) do update set faturamento = excluded.faturamento, pedidos = excluded.pedidos,
     origem = 'relatorio_semanal', demo = false
   where ifood_diario.demo or ifood_diario.origem in ('relatorio_semanal','mydash');
  return null;
end $$;
drop trigger if exists tg_rel_ifood on rel_vendas_dia;
create trigger tg_rel_ifood after insert or update on rel_vendas_dia for each row execute function tg_rel_ifood_diario();

create or replace function mydash_ifood(p_de date, p_ate date) returns int
language plpgsql security definer set search_path to 'public' as $$
declare n int;
begin
  perform set_config('fb.tr','1',true);
  insert into ifood_diario(loja_id, data, faturamento, pedidos, origem, demo)
  select d.loja_id, d.data, (d.canais->'iFood'->>0)::numeric, (d.canais->'iFood'->>1)::int, 'mydash', false
    from mydash_dia d
   where d.data between p_de and p_ate and d.canais ? 'iFood'
  on conflict (loja_id, data) do update set faturamento = excluded.faturamento, pedidos = excluded.pedidos, origem = 'mydash', demo = false
   where ifood_diario.demo or ifood_diario.origem = 'mydash';
  get diagnostics n = row_count; return n;
end $$;
revoke all on function mydash_ifood(date, date) from public, anon, authenticated;
-- mydash_sincronizar chama mydash_ifood(p_de, p_ate) antes do "return n"
-- mydash_pendentes: a lista "canal" também inclui dias sem iFood real em ifood_diario
