-- 58: itens pausados do cardápio iFood, um por linha (lidos de ifood_cardapio), para medir o faturamento perdido com pausas
create or replace view public.ifood_pausas with (security_invoker = true) as
select c.loja_id, c.data, c.atualizado_em, i->>'name' as item, i->>'category' as categoria, nullif(i->>'price','')::numeric as preco
from public.ifood_cardapio c, jsonb_array_elements(c.itens) i
where coalesce((i->>'paused')::boolean,false);
grant select on public.ifood_pausas to authenticated;
