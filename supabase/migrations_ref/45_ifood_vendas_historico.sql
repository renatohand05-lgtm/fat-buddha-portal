-- 45 · Histórico de vendas do iFood por dia (resumo de vendas do Portal do Parceiro)
-- Usado no comparativo com o ano anterior (comp) e para os dias em que a loja ainda não
-- tinha o caixa no Colibri (2025 e começo de 2026). Só grava pedidos e faturamento:
-- os demais campos do iFood (nota, preparo, logística) continuam vindo das outras leituras.
-- p = { itens: [{l: loja_id, d: 'AAAA-MM-DD', n: pedidos, v: faturamento}] }
create or replace function ifood_vendas_importar(p jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare n int;
begin
  if auth.uid() is not null and not gestor() then raise exception 'sem permissão'; end if;
  insert into ifood_diario(loja_id, data, pedidos, faturamento, origem, demo)
  select e->>'l', (e->>'d')::date, (e->>'n')::int, (e->>'v')::numeric, 'portal_ifood', false
    from jsonb_array_elements(coalesce(p->'itens','[]')) e
   where e->>'l' is not null and e->>'d' is not null
  on conflict (loja_id, data) do update set pedidos = excluded.pedidos, faturamento = excluded.faturamento, demo = false;
  get diagnostics n = row_count;
  return jsonb_build_object('dias', n);
end $$;
revoke all on function ifood_vendas_importar(jsonb) from public, anon;
grant execute on function ifood_vendas_importar(jsonb) to authenticated;
