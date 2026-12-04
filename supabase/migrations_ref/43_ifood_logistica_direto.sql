-- Logística diária lida direto do Portal do Parceiro iFood (Desempenho › Logística, Entrega Parceira / full service)
alter table public.ifood_diario
  add column if not exists preparo_config_min numeric,   -- tempo de preparo configurado (alvo do iFood)
  add column if not exists custo_entrega_medio numeric,  -- custo logístico médio por entrega (R$)
  add column if not exists ate_loja_min numeric,         -- entregador a caminho da loja
  add column if not exists ate_cliente_min numeric;      -- entregador a caminho do cliente
